// ❄️ LOKAL sinov uchun botni long-polling rejimida ishga tushiradi.
// (cPanel'da bot app.js ichida webhook orqali ishlaydi — bu fayl faqat lokal uchun.)
const { BOT_TOKEN } = require('./config');
if (!BOT_TOKEN || BOT_TOKEN === 'BU_YERGA_BOT_TOKEN') {
  console.log('\n⚠️  BOT_TOKEN qo\'yilmagan! config.js ni to\'ldiring.\n');
  process.exit(1);
}
const bot = require('./botcore');
bot.start({ onStart: (i) => console.log(`🤖 Bot (lokal long-polling): @${i.username}\n   To'xtatish: Ctrl+C`) });
