# 🚀 Deploy — internetga joylash (birga qilamiz)

## ⚠️ Avval o'qi: bu loyiha oddiy FTP'ga "tashlash" bilan ishlamaydi
Bizda DOIM ishlab turadigan 2 ta Node dastur bor:
- `bot.js` — Telegram bot (uzluksiz)
- `web.js` — sayt + real-vaqt (WebSocket), port 3000

Oddiy veb-hosting (faqat FTP) buni ko'tarmaydi. Kerak bo'ladi:
- **VPS** (SSH bor), YOKI
- **cPanel'da "Setup Node.js App"** imkoniyati.

## 🔐 Xavfsizlik (eng muhim)
1. **FTP parolingni o'zgartir** — u suhbatda yozilgan edi.
2. `config.js` — ICHIDA bot token bor. **Hech qachon** `public_html` (sayt ochiladigan papka) ichiga qo'yma va GitHub'ga yuklama. (`.gitignore` allaqachon himoyalaydi.)
3. Botdan shubha bo'lsa, @BotFather -> `/revoke` bilan tokenni yangilash mumkin.

## 🅰️ VPS (SSH bor bo'lsa) — tavsiya etiladi
```bash
# serverda:
cd ~/oyin
npm install
npm install -g pm2
pm2 start bot.js --name oyin-bot
pm2 start web.js --name oyin-web
pm2 save && pm2 startup     # qayta yoqilganda o'zi ishga tushadi
```
Keyin **nginx** bilan domenni 3000-portga ulaymiz (WebSocket/wss va SSL bilan).
Buni men sen uchun qadamma-qadam yozib beraman.

## 🅱️ cPanel ("Setup Node.js App" bo'lsa)
- Node App yaratamiz -> startup file: `web.js` -> port beradi.
- `npm install` (cPanel tugmasi orqali).
- `bot.js` ni doim ishlatish cPanel'da qiyin bo'lishi mumkin — buni tekshiramiz.

## 📋 Uyg'onganda menga shularni ayt:
1. `pdpserver.uz` qanday hosting? **VPS (SSH bor)** mi yoki **cPanel** mi?
2. SSH kirish bormi? (terminal orqali)
3. Domen `pdpserver.uz` shu o'yin uchunmi yoki boshqa sayt ham bormi?

Shuni bilsam — 10-15 daqiqada joylaymiz. 💪

---
## 💻 Hozircha lokal sinash
```
cd ~/Desktop/oyin
bash boshla.sh        # bot + sayt birga
```
Sayt: http://localhost:3000 · Bot: Telegram'da @sening_boting
