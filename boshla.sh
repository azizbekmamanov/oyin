#!/usr/bin/env bash
# ❄️ LOKAL sinov: sayt (app.js) + bot (bot.js long-polling) birga.
# (cPanel'da faqat app.js ishlaydi — bot u yerda webhook orqali.)
cd "$(dirname "$0")" || exit 1
pkill -f "node app.js" 2>/dev/null
pkill -f "node bot.js" 2>/dev/null
sleep 1

echo "🌐 Sayt ishga tushmoqda: http://localhost:3000"
node app.js &
echo "🤖 Bot ishga tushmoqda (long-polling)..."
node bot.js &

echo ""
echo "To'xtatish: Ctrl+C"
wait
