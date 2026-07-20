// ============================================================
//  ❄️ O'YIN SAYTI — 2-bosqich
//  Kirish (login_email + botdan kod) -> 2 daqiqalik faollashuv
//  -> 24 soat qoidasi -> chiqib ketganlarga RIP tosh.
//  Bot bilan BITTA game.db ni baham ko'radi.
// ============================================================
const http = require('http');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { WebSocketServer } = require('ws');
const db = require('./db');

const PORT = process.env.WEB_PORT || 3000;
const PUBLIC = path.join(__dirname, 'public');

// --- o'yin sozlamalari ---
const W = 1280, H = 720, SPEED = 3.6, PR = 20;
const DAY = 24 * 3600 * 1000;
const ACTIVATE_SECONDS = parseInt(process.env.ACTIVATE_SECONDS) || 120;  // 2 daqiqa faol bo'lish kerak
const STARS_NEEDED = parseInt(process.env.STARS_NEEDED) || 5;             // harakat isboti (yurib yulduz yig'ish)
const ELIM_EVERY = 60 * 1000;   // har daqiqada tekshir

// ---------- HTTP ----------
const TYPES = { '.html':'text/html', '.js':'application/javascript', '.css':'text/css' };
function send(res, code, data, type='application/json') {
  res.writeHead(code, { 'Content-Type': type });
  res.end(typeof data === 'string' ? data : JSON.stringify(data));
}
function body(req) {
  return new Promise((resolve) => {
    let b = ''; req.on('data', c => b += c); req.on('end', () => { try { resolve(JSON.parse(b||'{}')); } catch { resolve({}); } });
  });
}
function today() { const d = new Date(); return d.getFullYear()+'-'+(d.getMonth()+1)+'-'+d.getDate(); }
function counts() {
  const alive = db.prepare('SELECT COUNT(*) c FROM players WHERE alive=1').get().c;
  const dead  = db.prepare('SELECT COUNT(*) c FROM players WHERE alive=0').get().c;
  return { alive, dead };
}
function statusFor(p) {
  const days = Math.floor((Date.now() - p.joined_at) / DAY);
  const deadline = p.last_active + DAY;
  return {
    name: p.first_name, login: p.login_email, alive: !!p.alive,
    days, deadline, activatedToday: p.activated_day === today(),
    ...counts(),
  };
}

const server = http.createServer(async (req, res) => {
  const url = req.url.split('?')[0];

  // --- API ---
  if (url === '/api/login' && req.method === 'POST') {
    const { email, code } = await body(req);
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
    const token = new URL(req.url, 'http://x').searchParams.get('token');
    const s = token && db.prepare('SELECT * FROM sessions WHERE token=?').get(token);
    if (!s) return send(res, 401, { ok:false });
    const p = db.prepare('SELECT * FROM players WHERE tg_id=?').get(s.tg_id);
    return send(res, 200, { ok:true, status: statusFor(p) });
  }

  if (url === '/api/world' && req.method === 'GET') {
    const stones = db.prepare('SELECT name,days,x,y FROM stones ORDER BY id DESC LIMIT 200').all();
    return send(res, 200, { ok:true, stones, ...counts() });
  }

  // --- statik ---
  let f = url === '/' ? '/index.html' : url;
  const file = path.join(PUBLIC, path.normalize(f).replace(/^(\.\.[\/\\])+/, ''));
  if (!file.startsWith(PUBLIC)) return send(res, 403, 'forbidden', 'text/plain');
  fs.readFile(file, (err, data) => {
    if (err) return send(res, 404, '404', 'text/plain');
    send(res, 200, data, TYPES[path.extname(file)] || 'text/plain');
  });
});

// ---------- WebSocket: faollashuv xonasi ----------
const wss = new WebSocketServer({ server });
const room = new Map(); // ws -> {p, x,y, keys, joinAt, stars, done}
let stars = [];
let stonesCache = [];
function refreshStones() { stonesCache = db.prepare('SELECT name,days,x,y FROM stones ORDER BY id DESC LIMIT 200').all(); }
refreshStones();
function spawnStar() { return { x: 60+Math.random()*(W-120), y: 60+Math.random()*(H-120) }; }
while (stars.length < 4) stars.push(spawnStar());

wss.on('connection', (ws) => {
  let me = null;
  ws.on('message', (msg) => {
    let m; try { m = JSON.parse(msg); } catch { return; }
    if (m.type === 'auth') {
      const s = db.prepare('SELECT * FROM sessions WHERE token=?').get(m.token);
      if (!s) { ws.send(JSON.stringify({ type:'err', err:'Сессия тугаган, қайта кир.' })); return ws.close(); }
      const p = db.prepare('SELECT * FROM players WHERE tg_id=?').get(s.tg_id);
      if (!p) return ws.close();
      me = { p, x: p.x||W/2, y: p.y||H/2, keys:{}, joinAt: Date.now(),
             stars: 0, done: p.activated_day === today() || !p.alive };
      room.set(ws, me);
      ws.send(JSON.stringify({ type:'hello', name: p.first_name, alive: !!p.alive,
        needSeconds: ACTIVATE_SECONDS, needStars: STARS_NEEDED }));
    } else if (!me) { return; }
    else if (m.type === 'move') { me.keys = m.keys || {}; }
  });
  ws.on('close', () => {
    if (me) { db.prepare('UPDATE players SET x=?,y=? WHERE tg_id=?').run(Math.round(me.x), Math.round(me.y), me.p.tg_id); room.delete(ws); }
  });
  ws.on('error', () => {});
});

// o'yin sikli (15 fps)
setInterval(() => {
  for (const me of room.values()) {
    if (me.p.alive) {
      let dx=0, dy=0;
      if (me.keys.up) dy-=1; if (me.keys.down) dy+=1; if (me.keys.left) dx-=1; if (me.keys.right) dx+=1;
      if (dx||dy) { const l=Math.hypot(dx,dy); me.x=Math.max(PR,Math.min(W-PR,me.x+dx/l*SPEED*2)); me.y=Math.max(PR,Math.min(H-PR,me.y+dy/l*SPEED*2)); }
      // yulduz yig'ish (harakat isboti)
      for (const st of stars) {
        if (Math.hypot(me.x-st.x, me.y-st.y) < PR+16) { me.stars++; Object.assign(st, spawnStar()); }
      }
      // faollashuv tugadimi?
      const elapsed = (Date.now() - me.joinAt) / 1000;
      if (!me.done && elapsed >= ACTIVATE_SECONDS && me.stars >= STARS_NEEDED) {
        me.done = true;
        db.prepare('UPDATE players SET last_active=?, activated_day=? WHERE tg_id=?').run(Date.now(), today(), me.p.tg_id);
        me.p.last_active = Date.now();
      }
    }
  }
  // har bir mijozga holat yuborish
  const players = [...room.values()].map(r => ({ n: r.p.first_name, x: Math.round(r.x), y: Math.round(r.y), tg: r.p.tg_id, alive: !!r.p.alive }));
  for (const [ws, me] of room) {
    if (ws.readyState !== ws.OPEN) continue;
    const elapsed = Math.min(ACTIVATE_SECONDS, Math.floor((Date.now()-me.joinAt)/1000));
    ws.send(JSON.stringify({
      type:'state', players, stars, stones: stonesCache,
      you: { x:Math.round(me.x), y:Math.round(me.y), stars: me.stars,
             elapsed, need: ACTIVATE_SECONDS, needStars: STARS_NEEDED,
             done: me.done, alive: !!me.p.alive },
    }));
  }
}, 1000/15);

// ---------- 24 soat: chiqib ketganlarni aniqlash ----------
function runElimination() {
  const now = Date.now();
  const dead = db.prepare('SELECT * FROM players WHERE alive=1 AND (? - last_active) > ?').all(now, DAY);
  for (const p of dead) {
    const days = Math.floor((now - p.joined_at) / DAY);
    const x = p.x || (100+Math.random()*(W-200)), y = p.y || (100+Math.random()*(H-200));
    db.prepare('UPDATE players SET alive=0, days_survived=? WHERE tg_id=?').run(days, p.tg_id);
    db.prepare('INSERT INTO stones (tg_id,name,days,x,y,created_at) VALUES (?,?,?,?,?,?)').run(p.tg_id, p.first_name, days, Math.round(x), Math.round(y), now);
    console.log(`⚰️  ${p.first_name} chiqib ketdi (${days} kun).`);
  }
  if (dead.length) refreshStones();
}
setInterval(runElimination, ELIM_EVERY);
runElimination();

server.listen(PORT, () => console.log(`❄️  O'yin sayti: http://localhost:${PORT}  | faollashuv: ${ACTIVATE_SECONDS}s + ${STARS_NEEDED} yulduz`));
