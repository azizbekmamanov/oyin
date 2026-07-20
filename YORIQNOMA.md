# ❄️ O'yin Bot — ishga tushirish (1-bosqich)

## 1-qadam: Bot yaratish
1. Telegram'da **@BotFather** ni och.
2. `/newbot` yoz → botga nom ber → username ber (`...bot` bilan tugashi kerak).
3. BotFather senga **token** beradi (masalan: `8123456789:AAH...xyz`). Shuni nusxala.

## 2-qadam: O'z ID'ingni bilib ol
1. Telegram'da **@userinfobot** ga `/start` yoz.
2. U senga **Id** beradi (masalan: `123456789`). Shuni eslab qol.

## 3-qadam: config.js ni to'ldir
`config.js` faylini ochib, 2 ta joyni to'ldir:
```js
BOT_TOKEN: "8123456789:AAH...xyz",   // BotFather bergan token
ADMIN_ID: 123456789,                 // @userinfobot bergan ID (tirnoqsiz!)
```

## 4-qadam: Ishga tushir
Terminalda:
```
cd ~/Desktop/oyin
npm start
```
`🤖 Bot ishga tushdi: @sening_boting` chiqsa — tayyor!

Endi Telegram'da o'z botingga `/start` yozib sinab ko'r:
ism → familiya → telefon → o'yin logini olasan.
`/admin` yozsang (faqat sen) — ro'yxatdan o'tganlar ko'rinadi.

## To'xtatish
Terminalda **Ctrl+C**.

---
**Eslatma:** Token — bu parol. Hech kimga berma, GitHub'ga yuklama.
Bot uzluksiz ishlashi uchun kompyuter/terminal ochiq turishi kerak
(keyinroq doimiy serverga qo'yamiz).
