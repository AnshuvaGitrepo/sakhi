# Testing

The web layer runs in any desktop Chromium without the Android bridge (`window.Android` is missing, so state
goes to `localStorage`). That's how all automated tests run. Native parts (alarms, notifications, file
pickers, Back) need a real phone or emulator.

## Setup
```bash
pip install playwright pillow
python -m playwright install chromium          # or set CHROME=/path/to/chrome
```
Every script fakes the clock to **18 Dec 2026, 10:00 IST**, so expected values stay stable. Output goes to
`build/`.

## Automated checks
| Command | Checks | Pass |
|---|---|---|
| `node --check app/assets/app.js` | JS syntax | no output |
| key-parity one-liner (below) | every i18n key exists in en, hi and bn | `hi [] []` and `bn [] []` |
| `python scripts/tests/flows.py` | onboarding (Hindi, custom lengths) → late period → start/end period → day log save → plan ahead → PIN set, lock and unlock → backup import (bad and good) → Back closes the sheet | ends with `errors: []` |
| `python scripts/tests/updates.py` | (1.1.0) static network checks (permissions, only `Updater.java` uses the network, GitHub-only allow-list, WebView blocked, no network code in the page) and the update screens with a mocked updater in en/hi/bn | ends with `39/39 checks passed` |
| `python scripts/tests/shot.py en,hi,bn` | screenshots of every tab and the day sheet in 3 languages, plus the first scheduled alarms | sample data → next period 23 Dec, alarms 21, 22 and 23 Dec 09:00 |

Key-parity check (prints `hi [] []` and `bn [] []` when every key exists in all three languages):
```bash
node -e "eval(require('fs').readFileSync('app/assets/i18n.js','utf8')+';global.T=T');var k=Object.keys(T.en);['hi','bn'].forEach(l=>console.log(l,k.filter(x=>!(x in T[l])),Object.keys(T[l]).filter(x=>!(x in T.en))))"
```

Expected `flows.py` highlights: onboarding gives avgC 30 / avgP 6; the late scenario shows "17 days late";
starting today shows "Day 1"; the PIN wrong-entry message is "Wrong PIN".

## Manual checks on a phone (before each release)
1. Fresh install → onboarding → allow notifications (Android 13+ prompt).
2. Settings → **Send a test notification** → it appears; with discreet mode on, the text is generic.
3. Change the reminder time to 2 minutes from now with a period due in 2 days → the reminder arrives.
4. Reboot the phone → reminders are still scheduled (test again).
5. Save backup → file in Downloads/Drive → Delete all data → Restore → data is back.
6. App lock: set a PIN, send the app to the background for over 60 s, reopen → PIN asked.
7. Back button closes sheets and dialogs, then returns to Today, then leaves the app.
8. Update install (`adb install -r`) over the previous version → data intact.
9. Airplane mode → everything works; *Check for updates* says it couldn't reach GitHub.
10. Settings → Apps → Sakhi → Permissions shows only Notifications; data usage stays at a few KB per update check.
11. In-app update: with the previous version installed and a newer release published, *Check for updates* →
    Download → Install (allow "Install unknown apps" the first time) → Update → data intact, About shows the new version.

Brand-specific: on Xiaomi, Vivo, Oppo, Realme and Samsung, check that reminders arrive with battery set to
"No restrictions".
