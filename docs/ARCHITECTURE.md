# Architecture

Sakhi is a hybrid app: a ~400-line Java shell hosts a single-page web app (`app/assets/`) in a `WebView`.
All logic and UI live in JavaScript. Java does only what the web layer cannot: durable file storage, alarms,
notifications, Android file pickers and the Back button.

```
┌───────────────────────── MainActivity (WebView) ─────────────────────────┐
│ file:///android_asset/index.html  ── i18n.js · app.js · style.css        │
│        │  window.Android (JS bridge)              ▲ evaluateJavascript() │
│        ▼                                          │                      │
│  loadData/saveData ──► files/sakhi_data.json (+ .bak, atomic .tmp write) │
│  setAlarms(json) ────► Alarms ─► SharedPreferences "alarms" ─► AlarmMgr  │
│  exportBackup/importBackup ─► ACTION_CREATE_DOCUMENT / OPEN_DOCUMENT     │
│  requestNotificationPermission / notificationsEnabled / testNotification │
└──────────────────────────────────────────────────────────────────────────┘
 AlarmReceiver ─► Notify.show()  (daily alarms reschedule themselves)
 BootReceiver  ─► Alarms.apply() on BOOT_COMPLETED, MY_PACKAGE_REPLACED, TIME_SET, TIMEZONE_CHANGED
```

## Java classes (`app/src/com/anshuva/sakhi/`)

| Class | Responsibility |
|---|---|
| `MainActivity` | Creates the WebView (JS and DOM storage on, zoom off, text zoom clamped to 85–130 % of the system font scale). Blocks every URL that is not `file:///android_asset/`. Exposes the `Bridge` as `window.Android`. Handles SAF export/import results and the notification permission result. Back → `window.appBack()`, else `moveTaskToBack`. Since 1.1.0 it also blocks all WebView network loads (`setBlockNetworkLoads(true)`, `shouldInterceptRequest`) and hosts the updater bridge. |
| `Updater` | (1.1.0) The only network code: reads `AnshuvaGitrepo/sakhi` releases/latest, downloads the APK to the cache, checks SHA-256 against `SHA256SUMS.txt`, package, higher versionCode and signing certificate, then installs through a PackageInstaller session. HTTPS + host allow-list on every redirect |
| `UpdateReceiver` | (1.1.0) Not exported. Receives the installer result; starts Android's confirm screen on `STATUS_PENDING_USER_ACTION` and reports other results to the page |
| `Alarms` | `store(json)` saves the alarm plan; `apply()` cancels previously scheduled PendingIntents (`onceCount`, `dailyCount`) and schedules new ones. One-shot codes `100+i` (max 400), daily codes `5000+i` (max 10). Exact alarms when `canScheduleExactAlarms()`, else `setAndAllowWhileIdle`. |
| `AlarmReceiver` | Shows the notification from intent extras; for `daily=true` schedules the next day's alarm. Not exported. |
| `BootReceiver` | Exported (Android requires this for system broadcasts). It only calls `Alarms.apply()`. |
| `Notify` | Channel `sakhi_reminders` (IMPORTANCE_HIGH, vibration, rose light). Notifications use `VISIBILITY_PRIVATE` with a public version that shows only "Sakhi". `enabled()` checks the app-level and channel-level switches. |
| `Util` | UTF-8 file read/write. |

## JS bridge contract

| JS → Java | Returns | Notes |
|---|---|---|
| `loadData()` | `String` or `null` | Reads `sakhi_data.json`, falls back to `.bak` |
| `saveData(json)` | – | Writes `.tmp`, fsyncs, rotates the old file to `.bak`, renames |
| `setAlarms(json)` | – | Schema below |
| `notificationsEnabled()` | `boolean` | |
| `requestNotificationPermission()` | – | Runtime prompt on Android 13+, otherwise opens the app's notification settings |
| `testNotification(title, body)` | – | Notification id 9999 |
| `exportBackup(json, fileName)` | – | Result arrives via `window.onExportResult(bool)` |
| `importBackup()` | – | Result arrives via `window.onImportResult(text)` (empty string = cancelled or error) |

Alarm plan schema (built by `buildAlarms()` in `app.js`):
```json
{ "once":  [ { "t": 1798000000000, "title": "Period expected tomorrow", "body": "…" } ],
  "daily": [ { "id": 1, "h": 21, "m": 0, "title": "Time for your pill 💊", "body": "…" } ],
  "channel": "Reminders" }
```
Text is already localized, and already replaced when discreet mode is on. JS caps `once` at 250 entries.

### Update bridge (1.1.0)
- Methods: `appVersion()`, `updCheck()`, `updDownload()`, `updCancel()`, `updCanInstall()`, `updOpenSettings()`, `updInstall()`.
- Callbacks: `window.onUpdCheck(json)`, `onUpdProgress(pct, bytes)`, `onUpdReady(tag)`, `onUpdNeedPerm()`, `onUpdErr(code)`, `onUpdInstall(code, msg)`.
- The page never passes a URL: the download link comes only from the release JSON read by `Updater`.

## Web app (`app/assets/app.js`)

One IIFE in strict mode with these sections:

1. **Date helpers.** `dn('YYYY-MM-DD')` → UTC day number, `ds(n)` → string, `todayN()`, and `Intl` formatting
   with locales `en-IN`, `hi-IN` and `bn-IN-u-nu-latn` (Latin digits in Bengali).
2. **State.** `DEFAULTS` is deep-merged with the stored JSON (`merge()`), so new fields appear automatically.
   ```js
   { v:1,
     profile:{ name, lang:'en'|'hi'|'bn', cycleLen:28, periodLen:5, luteal:14, auto:true, weekStart:0, tempUnit:'F', onboarded },
     periodDays:['2026-12-01', …],                // sorted unique dates
     logs:{ 'YYYY-MM-DD':{ flow, prod:[], sym:[], mood:[], dis, sex, pill, water, weight, temp, note } },
     reminders:{ period:true, before:[2,1,0], time:'09:00', late:true, fertile:false, ovu:false,
                 pill:false, pillTime:'21:00', change:false, changeHours:4, log:false, logTime:'21:00', discreet:false },
     lock:{ enabled, hash, hint }, lastBackup:'YYYY-MM-DD'|null }
   ```
3. **i18n.** `t(key, vars)` with `{var}` placeholders; falls back to English, then to the key.
4. **Cycle engine.** `groups()`, `compute()` (memoized as `model()`, cleared by `invalidate()`),
   `dayInfo(n)` → `{per, pred, fer, ovu, chance, log}`, `phase(M)`.
5. **Period editing.** `startPeriod(n)` fills the average period length; `endPeriod(n)` trims or extends the
   current period; `toggleDay(n)` fills a new period when the day starts one; "Still on my period" extends
   by up to 2 days after the end.
6. **Views.** `viewToday`, `viewCalendar`, `viewInsights`, `viewSettings` return HTML strings; `bind()` uses
   event delegation on `data-act`; the day sheet is `openDay(n)`.
7. **Reminders.** `buildAlarms()` / `scheduleReminders()`. Saves are debounced 400 ms.
8. **PIN lock.** Pure-JS SHA-256 of `'sakhi-salt:' + pin`; re-locks after 60 s in the background
   (`visibilitychange`, driven by `web.onPause()/onResume()`).
9. **Onboarding.** Six steps: language, name, last period, period length, cycle length, reminders.
10. **Boot.** `window._sakhi` exposes helpers that the tests use (`S`, `compute`, `buildAlarms`, `dayInfo`,
    `setTab`, `openDay`, `dn`, `ds`).

## Resources

- Launcher: legacy round PNGs in `mipmap-*dpi/ic_launcher.png` plus an adaptive icon
  (`mipmap-anydpi-v26/ic_launcher.xml`, foreground, background and monochrome).
- Notification icon: white lotus `drawable-*dpi/ic_stat.png`.
- Theme `AppTheme`: Material Light NoActionBar, light status bar `#FFF7F9`.
- All icons are generated by `scripts/icon.py`.
