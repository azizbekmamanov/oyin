# 🚀 cPanel'ga joylash — qadamma-qadam

Bizning dastur: bitta Node ilova `app.js` (sayt + Telegram bot webhook + cron).
WebSocket ishlatilmaydi (polling) — cPanel'ga mos. Baza: `game.db` (better-sqlite3, doimiy saqlanadi).

---
## 1-qadam: Fayllarni serverga yukla
`~/Desktop/oyin` papkasini serverga yukla — lekin **public_html ICHIGA EMAS**.
Masalan home papkada: `/home/USER/oyin`
- Usul A: cPanel **File Manager** -> zip qilib yuklab, ochish.
- Usul B: **Git** (agar repo bo'lsa).

⚠️ **YUKLAMA:** `node_modules/`, `game.db*` (ularni serverda qaytadan yaratamiz).
✅ **YUKLA:** `app.js, bot.js, botcore.js, db.js, settings.js, config.js, package.json, public/`

⚠️ `config.js` ICHIDA bot token bor — u public_html'da BO'LMASLIGI kerak (home papkada xavfsiz).

---
## 2-qadam: cPanel -> "Setup Node.js App"
**Create Application:**
- **Node.js version:** eng yangisini tanla (18 yoki undan yuqori).
- **Application mode:** Production
- **Application root:** `oyin` (yuklagan papkang)
- **Application URL:** `pdpserver.uz` (yoki subdomen: `oyin.pdpserver.uz`)
- **Application startup file:** `app.js`

**Create** bos.

---
## 3-qadam: Kutubxonalarni o'rnat
Xuddi shu sahifada **"Run NPM Install"** tugmasini bos.
(grammy, ws, better-sqlite3 o'rnatiladi — better-sqlite3 tayyor binary tortib oladi.)

Keyin **"Restart"** (yoki Start) bos. Sayt ochilishi kerak: `https://pdpserver.uz`

---
## 4-qadam: Telegram webhook'ni ulash (BIR MARTA)
Brauzerda shu manzilni och (`<TOKEN>` o'rniga config.js'dagi bot tokeningni qo'y):
```
https://api.telegram.org/bot<TOKEN>/setWebhook?url=https://pdpserver.uz/webhook/acb2b4b9e5a71903af077c37
```
`{"ok":true,"result":true,"description":"Webhook was set"}` chiqsa — bot tayyor!
(Agar subdomen ishlatsang, URL'ni mos o'zgartir.)

Tekshirish: Telegram'da botga `/start` yoz — javob bersa, ishladi. ✅

---
## 5-qadam: Cron — chiqarib tashlash ishlab tursin
cPanel -> **Cron Jobs** -> har **10 daqiqada**:
```
curl -s "https://pdpserver.uz/cron/059cbad4df0166633c808a17" >/dev/null 2>&1
```
Bu 24 soat kirmaganlarni chiqaradi va dasturni "uxlab qolishdan" saqlaydi.

---
## Tayyor! 🎉
- Bot: `@vazivachibot` -> ro'yxat -> login beradi
- Sayt: `https://pdpserver.uz` -> login + kod -> faollashuv
- Ma'lumot `game.db`'da doimiy saqlanadi (cPanel diski o'chmaydi)

## Muammo bo'lsa
- Sayt ochilmasa: cPanel Node App -> **stderr log** ni ko'r.
- better-sqlite3 o'rnatilmasa: Node versiyasini boshqasiga o'zgartirib, qayta "Run NPM Install".
- Bot javob bermasa: 4-qadam webhook URL to'g'rimi tekshir.

Har qanday xato chiqsa — menga ko'rsat, birga tuzatamiz.
