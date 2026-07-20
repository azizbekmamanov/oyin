// ❄️ Admin sozlamalari + o'yin fazasi + fon (skin) — bot va sayt baham ko'radi.
const db = require('./db');
const DAY = 24 * 3600 * 1000;

function getS(k, def=null) { const r = db.prepare('SELECT value FROM settings WHERE key=?').get(k); return r ? r.value : def; }
function setS(k, v) { db.prepare('INSERT INTO settings(key,value) VALUES(?,?) ON CONFLICT(key) DO UPDATE SET value=excluded.value').run(k, String(v)); }

const gameStart = () => parseInt(getS('game_start', '0')) || 0;
const durationDays = () => parseInt(getS('duration_days', '0')) || 0;
function gameEnd() { const s = gameStart(), d = durationDays(); return (s && d) ? s + d * DAY : 0; }

// 'unset' | 'waiting' | 'running' | 'ended'
function gamePhase(now = Date.now()) {
  const s = gameStart(); if (!s) return 'unset';
  if (now < s) return 'waiting';
  const e = gameEnd(); if (e && now > e) return 'ended';
  return 'running';
}

// o'yinchi necha kun omon qolgan (o'yin boshlanishidan)
function survivedDays(p, now = Date.now()) {
  const s = gameStart(); if (!s) return 0;
  if (!p.alive) return p.days_survived || 0;
  const e = gameEnd();
  const end = (e && now > e) ? e : now;
  return Math.max(0, Math.floor((end - s) / DAY));
}

// fon (skin) — omon qolgan kunga qarab
function skin(days) {
  if (days >= 7) return { id:'crown', emoji:'👑', name:'Тож',     bg:'#5a1a2e', bg2:'#7a1f3d' };
  if (days >= 3) return { id:'happy', emoji:'😄', name:'Кулги',    bg:'#b8860b', bg2:'#caa400' };
  if (days >= 1) return { id:'heart', emoji:'💗', name:'Юрак',     bg:'#7a2a52', bg2:'#9b3a6a' };
  return            { id:'skull', emoji:'💀', name:'Скелет',   bg:'#141a2e', bg2:'#1e2742' };
}

module.exports = { DAY, getS, setS, gameStart, durationDays, gameEnd, gamePhase, survivedDays, skin };
