// ============================================================
//  ❄️ O'YIN — BIRLASHGAN SERVER (cPanel / Passenger uchun)
//  Bitta dastur: sayt + API + faollashuv(polling) + Telegram webhook + cron.
//  Lokalda ham ishlaydi: `node app.js` (bot esa lokalda `node bot.js`).
// ============================================================
const http = require('http');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { webhookCallback } = require('grammy');
const { WEBHOOK_SECRET, CRON_SECRET } = require('./config');
const db = require('./db');
const G = require('./settings');
const bot = require('./botcore');

const PORT = process.env.PORT || process.env.WEB_PORT || 3000;
const PUBLIC = path.join(__dirname, 'public');

// Server HECH QACHON crash bo'lmasligi kerak (bot xatosi, user botni bloklashi va h.k.)
process.on('unhandledRejection', (e) => console.error('unhandledRejection:', (e && e.message) || e));
process.on('uncaughtException',  (e) => console.error('uncaughtException:',  (e && e.message) || e));

// --- o'yin sozlamalari ---
const W = 1280, H = 720, PR = 20;
const DAY = 24 * 3600 * 1000;
const ACTIVATE_SECONDS = parseInt(process.env.ACTIVATE_SECONDS) || 120;
const STARS_NEEDED = parseInt(process.env.STARS_NEEDED) || 5;
const ELIM_EVERY = 60 * 1000;
const SESSION_IDLE = 12 * 1000;   // 12s poll bo'lmasa faollashuv sessiyasi tugaydi

// ---------- yordamchilar ----------
const TYPES = { '.html':'text/html', '.js':'application/javascript', '.css':'text/css' };
function send(res, code, data, type='application/json') {
  res.writeHead(code, { 'Content-Type': type });
  res.end(typeof data === 'string' || Buffer.isBuffer(data) ? data : JSON.stringify(data));
}
function readBody(req) {
  return new Promise((resolve) => { let b=''; req.on('data', c=>b+=c); req.on('end', ()=>{ try{resolve(JSON.parse(b||'{}'));}catch{resolve({});} }); });
}
function today() { const d = new Date(); return d.getFullYear()+'-'+(d.getMonth()+1)+'-'+d.getDate(); }
function counts() {
  return { alive: db.prepare('SELECT COUNT(*) c FROM players WHERE alive=1').get().c,
           dead:  db.prepare('SELECT COUNT(*) c FROM players WHERE alive=0').get().c };
}
function topSurvivor() {
  const all = db.prepare('SELECT first_name,alive,days_survived,joined_at FROM players').all();
  let best = null, bd = -1;
  for (const p of all) { const d = G.survivedDays(p); if (d > bd) { bd = d; best = p; } }
  return best ? { name: best.first_name, days: bd } : null;
}
function statusFor(p) {
  const days = G.survivedDays(p);
  const phase = G.gamePhase();
  return { name:p.first_name, login:p.login_email, alive:!!p.alive,
           days, deadline:p.last_active+DAY, activatedToday:p.activated_day===today(),
           phase, startAt:G.gameStart(), endAt:G.gameEnd(), skin:G.skin(days),
           winner: phase==='ended' ? topSurvivor() : null, ...counts() };
}
function sessionPlayer(token) {
  const s = token && db.prepare('SELECT * FROM sessions WHERE token=?').get(token);
  return s ? db.prepare('SELECT * FROM players WHERE tg_id=?').get(s.tg_id) : null;
}

// ---------- faollashuv (polling) ----------
const actSessions = new Map(); // tg_id -> {x,y,stars,startAt,lastPoll,done}
let stars = [];
function spawnStar() { return { x:60+Math.random()*(W-120), y:60+Math.random()*(H-120) }; }
while (stars.length < 4) stars.push(spawnStar());
let stonesCache = [];
function refreshStones() { stonesCache = db.prepare('SELECT name,days,x,y FROM stones ORDER BY id DESC LIMIT 200').all(); }
refreshStones();

// eskirgan sessiyalarni tozalash
setInterval(() => { const now=Date.now(); for (const [id,s] of actSessions) if (now-s.lastPoll>SESSION_IDLE) actSessions.delete(id); }, 5000);

// ---------- 24 soat: chiqarib tashlash ----------
function runElimination() {
  if (G.gamePhase() !== 'running') return;   // faqat o'yin davom etayotganda
  const now = Date.now();
  const start = G.gameStart();
  const alive = db.prepare('SELECT * FROM players WHERE alive=1').all();
  let changed = false;
  for (const p of alive) {
    const eff = Math.max(p.last_active, start);   // o'yin boshlanishidan 24s beriladi
    if (now - eff <= DAY) continue;
    const days = G.survivedDays(p);
    const x = p.x || (100+Math.random()*(W-200)), y = p.y || (100+Math.random()*(H-200));
    db.prepare('UPDATE players SET alive=0, days_survived=? WHERE tg_id=?').run(days, p.tg_id);
    db.prepare('INSERT INTO stones (tg_id,name,days,x,y,created_at) VALUES (?,?,?,?,?,?)').run(p.tg_id, p.first_name, days, Math.round(x), Math.round(y), now);
    console.log(`⚰️  ${p.first_name} chiqib ketdi (${days} kun).`);
    changed = true;
  }
  if (changed) refreshStones();
}
setInterval(runElimination, ELIM_EVERY);

// ---------- Telegram webhook ----------
const handleUpdate = webhookCallback(bot, 'http');

// ---------- HTTP server ----------
const server = http.createServer(async (req, res) => {
  const url = req.url.split('?')[0];
  try {
    // Telegram webhook
    if (url === '/webhook/' + WEBHOOK_SECRET && req.method === 'POST') {
      try { return await handleUpdate(req, res); }
      catch (e) { console.error('webhook xato:', (e && e.message) || e); if (!res.headersSent) send(res, 200, { ok:true }); return; }
    }

    // cron (cPanel cron shu manzilni chaqiradi)
    if (url === '/cron/' + CRON_SECRET) { runElimination(); return send(res, 200, { ok:true, ran:Date.now() }); }

    // sog'liq tekshiruvi (uptime ping)
    if (url === '/health') return send(res, 200, { ok:true });

    // --- API ---
    if (url === '/api/login' && req.method === 'POST') {
      const { email, code } = await readBody(req);
      const p = db.prepare('SELECT * FROM players WHERE login_email=?').get(String(email||'').trim().toLowerCase());
      if (!p) return send(res, 400, { ok:false, err:'Бундай логин топилмади. Аввал ботда рўйхатдан ўт.' });
      const row = db.prepare('SELECT * FROM login_codes WHERE tg_id=? AND code=?').get(p.tg_id, String(code||'').trim());
      if (!row) return send(res, 400, { ok:false, err:'Код нотўғри.' });
      if (Date.now() > row.expires_at) { db.prepare('DELETE FROM login_codes WHERE tg_id=?').run(p.tg_id); return send(res, 400, { ok:false, err:'Код муддати тугаган. Ботдан янги код ол.' }); }
      db.prepare('DELETE FROM login_codes WHERE tg_id=?').run(p.tg_id);
      const token = crypto.randomUUID();
      db.prepare('INSERT INTO sessions (token,tg_id,created_at) VALUES (?,?,?)').run(token, p.tg_id, Date.now());
      return send(res, 200, { ok:true, token, status: statusFor(p) });
    }

    if (url === '/api/me' && req.method === 'GET') {
      const p = sessionPlayer(new URL(req.url,'http://x').searchParams.get('token'));
      if (!p) return send(res, 401, { ok:false });
      return send(res, 200, { ok:true, status: statusFor(p) });
    }

    if (url === '/api/world' && req.method === 'GET') {
      runEliminationThrottled();
      return send(res, 200, { ok:true, stones: stonesCache, ...counts() });
    }

    // --- faollashuv polling ---
    if (url === '/api/act/poll' && req.method === 'POST') {
      const { token, x, y } = await readBody(req);
      const p = sessionPlayer(token);
      if (!p) return send(res, 401, { ok:false });
      const now = Date.now();
      const phase = G.gamePhase();
      let s = actSessions.get(p.tg_id);
      const alreadyDone = p.activated_day === today() || !p.alive;
      if (!s) s = { x:p.x||W/2, y:p.y||H/2, stars:0, startAt:now, lastPoll:now, done:alreadyDone };
      s.lastPoll = now;
      if (p.alive && !s.done && phase === 'running') {
        const ox = s.x, oy = s.y;
        if (typeof x==='number' && typeof y==='number') { s.x=Math.max(PR,Math.min(W-PR,x)); s.y=Math.max(PR,Math.min(H-PR,y)); }
        // eski->yangi nuqta orasida yulduz to'qnashuvi (sakrab o'tib ketmasin)
        for (const st of stars) {
          let hit = false;
          for (let t=0; t<=1.0001; t+=0.25) {
            const px=ox+(s.x-ox)*t, py=oy+(s.y-oy)*t;
            if (Math.hypot(px-st.x, py-st.y) < PR+18) { hit=true; break; }
          }
          if (hit) { s.stars++; Object.assign(st, spawnStar()); }
        }
        const elapsed = (now - s.startAt)/1000;
        if (elapsed >= ACTIVATE_SECONDS && s.stars >= STARS_NEEDED) {
          s.done = true;
          db.prepare('UPDATE players SET last_active=?, activated_day=?, x=?, y=? WHERE tg_id=?').run(now, today(), Math.round(s.x), Math.round(s.y), p.tg_id);
        }
      }
      actSessions.set(p.tg_id, s);
      const others = [];
      for (const [tid, os] of actSessions) others.push({ tg:tid, x:Math.round(os.x), y:Math.round(os.y), me:tid===p.tg_id });
      const elapsed = Math.min(ACTIVATE_SECONDS, Math.floor((now - s.startAt)/1000));
      const days = G.survivedDays(p);
      return send(res, 200, { ok:true, stars, stones: stonesCache, players: others,
        phase, startAt:G.gameStart(), endAt:G.gameEnd(), skin:G.skin(days),
        winner: phase==='ended' ? topSurvivor() : null,
        you: { x:Math.round(s.x), y:Math.round(s.y), stars:s.stars, elapsed, need:ACTIVATE_SECONDS, needStars:STARS_NEEDED, done:s.done, alive:!!p.alive, days } });
    }

    // --- statik ---
    let f = url === '/' ? '/index.html' : url;
    const file = path.join(PUBLIC, path.normalize(f).replace(/^(\.\.[\/\\])+/, ''));
    if (!file.startsWith(PUBLIC)) return send(res, 403, 'forbidden', 'text/plain');
    fs.readFile(file, (err, data) => err ? send(res, 404, '404', 'text/plain') : send(res, 200, data, TYPES[path.extname(file)]||'text/plain'));
  } catch (e) {
    console.error('server xato:', e); send(res, 500, { ok:false });
  }
});

// elimination'ni juda tez-tez chaqirmaslik uchun
let lastElim = 0;
function runEliminationThrottled() { const now=Date.now(); if (now-lastElim > 30000) { lastElim=now; runElimination(); } }

(async () => {
  await bot.init();
  runElimination();
  server.listen(PORT, () => console.log(`❄️  O'yin serveri tayyor (port ${PORT}) · webhook+sayt+cron`));
})();
