#!/usr/bin/env bash
# Holt die neueste APK und HTML der Lern-App aus dem App-Repo und passt die Karte "Fips Bau-Quiz" in index.html an.
# Aufruf: tools/fips-update.sh <Pfad zum App-Repo, Stand origin/main>
set -euo pipefail
app=$(cd "$1" && pwd)
cd "$(dirname "$0")/.."
apk=$(ls "$app"/dist/fips-bau-quiz-offline-v*.apk | sort -V | tail -1)
html=$(ls "$app"/dist/fips-bau-quiz-offline-v*.html | sort -V | tail -1)
ver() { basename "$1" | sed -E 's/.*-v([0-9.]+)\.(apk|html)$/\1/'; }
echo "APK $(ver "$apk"), HTML $(ver "$html")"
unzip -tq "$apk" >/dev/null
grep -q "VERSION = '$(ver "$html")'" "$html"
cp "$apk" fips-bau-quiz.apk
cp "$html" fips-bau-quiz.html
APP="$app" node <<'JS'
const fs = require('fs'), vm = require('vm'), app = process.env.APP;
const mb = (f) => Math.round(fs.statSync(f).size / 1e6);
// Fragen zählen: alle Datendateien, die die App in QDATA schreibt
const box = { QDATA: [] }; box.globalThis = box.window = box; vm.createContext(box);
for (const f of fs.readdirSync(app + '/public/data').filter((f) => /^q-.*\.js$/.test(f) && f !== 'q-img.js'))
  vm.runInContext(fs.readFileSync(app + '/public/data/' + f, 'utf8'), box, { filename: f });
const n = Math.floor(box.QDATA.length / 100) * 100;
if (n < 500) throw new Error('Fragenzahl unplausibel: ' + box.QDATA.length);
let s = fs.readFileSync('index.html', 'utf8');
const set = (re, to) => { if ((s.match(re) || []).length !== 1) throw new Error('Stelle nicht eindeutig: ' + re); s = s.replace(re, to); };
set(/über \d+ Fragen/g, `über ${n} Fragen`);
set(/more than [\d,]+ questions/g, `more than ${n.toLocaleString('en-US')} questions`);
set(/data-count="\d{3,}">\d+</g, `data-count="${box.QDATA.length}">${box.QDATA.length}<`);
set(/APK für Android \(\d+ MB\)/g, `APK für Android (${mb('fips-bau-quiz.apk')} MB)`);
set(/Android APK \(\d+ MB\)/g, `Android APK (${mb('fips-bau-quiz.apk')} MB)`);
set(/Im Browser öffnen \(\d+ MB\)/g, `Im Browser öffnen (${mb('fips-bau-quiz.html')} MB)`);
set(/Open in browser \(\d+ MB\)/g, `Open in browser (${mb('fips-bau-quiz.html')} MB)`);
fs.writeFileSync('index.html', s);
console.log('Fragen: ' + box.QDATA.length);
JS
git status --short
