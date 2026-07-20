// ❄️ Bot mantig'i (handlerlar). bot.js (lokal) va app.js (cPanel webhook) shuni ishlatadi.
const { Bot, Keyboard } = require('grammy');
const crypto = require('crypto');
const { BOT_TOKEN, ADMIN_ID, GAME_DOMAIN } = require('./config');
const db = require('./db');
const G = require('./settings');

function fmtTime(ms) {
  if (!ms) return '—';
  const d = new Date(ms);
  const p = n => String(n).padStart(2,'0');
  return `${d.getFullYear()}-${p(d.getMonth()+1)}-${p(d.getDate())} ${p(d.getHours())}:${p(d.getMinutes())}`;
}
const PHASE_TXT = { unset:'⚙️ белгиланмаган', waiting:'⏳ кутилмоқда', running:'🟢 давом этмоқда', ended:'🏁 тугаган' };

const PHONE_SALT = 'qor-oyin-2026-salt';
const CODE_TTL = 2 * 60 * 1000;

const TR = {а:'a',б:'b',в:'v',г:'g',д:'d',е:'e',ё:'yo',ж:'j',з:'z',и:'i',й:'y',к:'k',л:'l',м:'m',н:'n',о:'o',п:'p',р:'r',с:'s',т:'t',у:'u',ф:'f',х:'h',ц:'ts',ч:'ch',ш:'sh',щ:'sh',ъ:'',ы:'i',ь:'',э:'e',ю:'yu',я:'ya',ў:'o',қ:'q',ғ:'g',ҳ:'h'};
const translit = s => (s||'').toLowerCase().split('').map(c => TR[c]!==undefined?TR[c]:c).join('').replace(/[^a-z0-9]/g,'');
const hashPhone = p => crypto.createHash('sha256').update(PHONE_SALT + String(p).replace(/\D/g,'')).digest('hex');
function makeLogin(first, last) {
  const base = (translit(last)+translit(first)) || 'oyinchi';
  let email = base + '@' + GAME_DOMAIN, n = 1;
  while (db.prepare('SELECT 1 FROM players WHERE login_email=?').get(email)) email = base + (++n) + '@' + GAME_DOMAIN;
  return email;
}

const steps = new Map();
const bot = new Bot(BOT_TOKEN);

const mainMenu = () => new Keyboard().text('🔑 Сайтга кириш коди').row().text('📊 Менинг ҳолатим').resized();
const phoneKb  = () => new Keyboard().requestContact('📱 Рақамни улашиш').resized().oneTime();

bot.command('start', async (ctx) => {
  const id = ctx.from.id;
  const me = db.prepare('SELECT * FROM players WHERE tg_id=?').get(id);
  if (me) return ctx.reply(`Салом, ${me.first_name}! 👋\nСен аллақачон рўйхатдасан.\n\n🎮 Логин: ${me.login_email}`, { reply_markup: mainMenu() });
  steps.set(id, { step: 'name' });
  await ctx.reply('❄️ Хуш келибсан, ўйинга!\n\nИсмингни ёз (фақат исм):', { reply_markup: { remove_keyboard: true } });
});

bot.command('admin', async (ctx) => {
  if (ctx.from.id !== ADMIN_ID) return;
  const total  = db.prepare('SELECT COUNT(*) c FROM players').get().c;
  const aliveN = db.prepare('SELECT COUNT(*) c FROM players WHERE alive=1').get().c;
  let t = `👑 АДМИН ПАНЕЛ\n\n`
    + `Ҳолат: ${PHASE_TXT[G.gamePhase()]}\n`
    + `🚀 Бошланиш: ${fmtTime(G.gameStart())}\n`
    + `🏁 Тугаш: ${fmtTime(G.gameEnd())} (${G.durationDays()||'—'} кун)\n`
    + `👥 Жами: ${total} · 🟢 Тирик: ${aliveN}\n\n`
    + `КОМАНДАЛАР:\n`
    + `/boshlash 2026-07-01 20:00 — қачон бошланиши\n`
    + `/boshla_hozir — ҳозир бошлаш\n`
    + `/davomiylik 30 — неча кун давом этади\n`
    + `/royxat — ўйинчилар рўйхати\n`
    + `/toxtat — ўйинни бекор қилиш (вақтни ўчиради)`;
  await ctx.reply(t);
});

bot.command('royxat', async (ctx) => {
  if (ctx.from.id !== ADMIN_ID) return;
  const rows = db.prepare('SELECT tg_id,username,first_name,last_name,login_email,alive,days_survived FROM players ORDER BY joined_at DESC LIMIT 40').all();
  let t = `👥 ЎЙИНЧИЛАР (${rows.length}):`;
  if (!rows.length) t += '\n\n(ҳали ҳеч ким йўқ)';
  for (const r of rows) t += `\n\n${r.alive?'🟢':'⚰️'} ${r.first_name} ${r.last_name} | @${r.username||'—'}\n   id:${r.tg_id} · ${r.login_email} · ${r.days_survived} кун`;
  await ctx.reply(t);
});

bot.command('boshlash', async (ctx) => {
  if (ctx.from.id !== ADMIN_ID) return;
  const m = (ctx.match || '').match(/(\d{4})-(\d{1,2})-(\d{1,2})\s+(\d{1,2}):(\d{2})/);
  if (!m) return ctx.reply('Формат: /boshlash 2026-07-01 20:00');
  const t = new Date(+m[1], +m[2]-1, +m[3], +m[4], +m[5], 0).getTime();
  if (isNaN(t)) return ctx.reply('Сана нотўғри. Намуна: /boshlash 2026-07-01 20:00');
  G.setS('game_start', t);
  await ctx.reply(`✅ Ўйин бошланиши: ${fmtTime(t)}\n🏁 Тугаш: ${fmtTime(G.gameEnd())}\nҲолат: ${PHASE_TXT[G.gamePhase()]}`);
});

bot.command('boshla_hozir', async (ctx) => {
  if (ctx.from.id !== ADMIN_ID) return;
  G.setS('game_start', Date.now());
  await ctx.reply(`✅ Ўйин ҲОЗИР бошланди!\n🏁 Тугаш: ${fmtTime(G.gameEnd())}\nҲолат: ${PHASE_TXT[G.gamePhase()]}`);
});

bot.command('davomiylik', async (ctx) => {
  if (ctx.from.id !== ADMIN_ID) return;
  const n = parseInt(ctx.match);
  if (!n || n < 1) return ctx.reply('Формат: /davomiylik 30  (кунларда)');
  G.setS('duration_days', n);
  await ctx.reply(`✅ Давомийлик: ${n} кун\n🚀 Бошланиш: ${fmtTime(G.gameStart())}\n🏁 Тугаш: ${fmtTime(G.gameEnd())}`);
});

bot.command('toxtat', async (ctx) => {
  if (ctx.from.id !== ADMIN_ID) return;
  G.setS('game_start', 0);
  await ctx.reply('🛑 Ўйин бекор қилинди (бошланиш вақти ўчирилди).');
});

bot.on('message:contact', async (ctx) => {
  const id = ctx.from.id;
  const st = steps.get(id);
  if (!st || st.step !== 'phone') return;
  const c = ctx.message.contact;
  if (c.user_id !== id) return ctx.reply('Илтимос, ўз рақамингни «📱 Рақамни улашиш» тугмаси орқали юбор.', { reply_markup: phoneKb() });
  const ph = hashPhone(c.phone_number);
  if (db.prepare('SELECT 1 FROM players WHERE phone_hash=?').get(ph)) {
    steps.delete(id);
    return ctx.reply('⚠️ Бу телефон рақам аллақачон рўйхатдан ўтган.\nБитта одам — битта аккаунт.', { reply_markup: { remove_keyboard: true } });
  }
  const email = makeLogin(st.first, st.last);
  const now = Date.now();
  db.prepare(`INSERT INTO players (tg_id,username,first_name,last_name,phone_hash,login_email,joined_at,last_active,alive,days_survived)
              VALUES (?,?,?,?,?,?,?,?,1,0)`).run(id, ctx.from.username||null, st.first, st.last, ph, email, now, now);
  steps.delete(id);
  await ctx.reply(
    `✅ Рўйхатдан ўтдинг, ${st.first}!\n\n🎮 Сайтга кириш логининг:\n\`${email}\`\n\n`
    + `Сайтда шу логинни ёзасан → ботдан кириш коди келади (2 дақиқа амал қилади).\n\n`
    + `⏰ Эсла: ҳар 24 соатда камида 1 марта актив бўлишинг шарт, бўлмаса ўйиндан чиқиб қоласан!`,
    { reply_markup: mainMenu(), parse_mode: 'Markdown' });
});

bot.on('message:text', async (ctx) => {
  const id = ctx.from.id;
  const text = ctx.message.text.trim();
  const me = db.prepare('SELECT * FROM players WHERE tg_id=?').get(id);
  if (me) {
    if (text === '🔑 Сайтга кириш коди') {
      const code = String(Math.floor(10000 + Math.random()*90000));
      db.prepare('DELETE FROM login_codes WHERE tg_id=?').run(id);
      db.prepare('INSERT INTO login_codes (tg_id,code,expires_at) VALUES (?,?,?)').run(id, code, Date.now()+CODE_TTL);
      return ctx.reply(`🔑 Сайтга кириш коди:\n\n*${code}*\n\n⏱ 2 дақиқа амал қилади.`, { parse_mode: 'Markdown' });
    }
    if (text === '📊 Менинг ҳолатим') {
      const d = new Date(me.last_active + 24*3600*1000);
      const hh = String(d.getHours()).padStart(2,'0'), mm = String(d.getMinutes()).padStart(2,'0');
      return ctx.reply(`📊 Сенинг ҳолатинг:\n\n${me.alive?'🟢 Тирик':'⚰️ Чиққансан'}\n🏆 Омон қолган кун: ${me.days_survived}\n🎮 Логин: ${me.login_email}\n⏰ Кейинги муддат: ${hh}:${mm} гача актив бўл!`, { reply_markup: mainMenu() });
    }
  }
  const st = steps.get(id);
  if (!st) { if (!me) return ctx.reply('Бошлаш учун /start ни бос.'); return; }
  if (st.step === 'name') {
    if (text.length < 2) return ctx.reply('Илтимос, исмингни тўғри ёз:');
    st.first = text.slice(0,20); st.step = 'surname';
    return ctx.reply(`Раҳмат, ${st.first}!\nЭнди фамилиянгни ёз:`);
  }
  if (st.step === 'surname') {
    if (text.length < 2) return ctx.reply('Илтимос, фамилиянгни тўғри ёз:');
    st.last = text.slice(0,20); st.step = 'phone';
    return ctx.reply('Энди телефон рақамингни улаш (битта одам — битта аккаунт текшируви учун):', { reply_markup: phoneKb() });
  }
});

bot.catch((err) => console.error('Bot xatosi:', err.error || err));

module.exports = bot;
