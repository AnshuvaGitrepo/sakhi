<p align="center">
  <img src="docs/banner.svg" alt="Sakhi banner" width="100%">
</p>

<h1 align="center">Sakhi</h1>

<p align="center">
  <b>A private period and cycle tracker for Android, made for Indian women.</b><br>
  English · हिन्दी · বাংলা. Everything you log stays on your phone: no account, no ads, no tracking.
</p>

<p align="center">
  <a href="https://github.com/AnshuvaGitrepo/sakhi/releases/latest"><img alt="Release" src="https://img.shields.io/github/v/release/AnshuvaGitrepo/sakhi?color=c2185b"></a>
  <a href="https://github.com/AnshuvaGitrepo/sakhi/releases"><img alt="Downloads" src="https://img.shields.io/github/downloads/AnshuvaGitrepo/sakhi/total?color=c2185b&label=downloads"></a>
  <img alt="Android 7+" src="https://img.shields.io/badge/Android-7%2B-c2185b">
  <img alt="Update tests" src="https://img.shields.io/badge/update%20tests-39%2F39-2e7d32">
  <a href="LICENSE"><img alt="MIT License" src="https://img.shields.io/badge/license-MIT-blue"></a>
</p>

<p align="center">
  <img src="docs/screenshots/hero.png" alt="Sakhi: Today screen, calendar and an in-app update" width="720">
</p>

---

## Download

| File | What it is | Notes |
| --- | --- | --- |
| [`Sakhi-Period-Tracker-v1.1.1.apk`](https://github.com/AnshuvaGitrepo/sakhi/releases/latest) | The app, for Android 7 and newer | Signed with the same key as every earlier version, so it installs over them and keeps your data. |
| [`Sakhi-Updating-the-app-v1.1.0.pdf`](https://github.com/AnshuvaGitrepo/sakhi/releases/latest) | How to update from inside the app, 2 pages | New in 1.1.0. |
| [`Sakhi-Privacy-and-Security-Brief-v1.1.0.pdf`](https://github.com/AnshuvaGitrepo/sakhi/releases/latest) | Privacy and security brief, 8 pages | Every permission and connection, and how to check them yourself. |
| [`Sakhi-How-to-use-v1.1.0.mp4`](https://github.com/AnshuvaGitrepo/sakhi/releases/latest) | Video tutorial, 2 min 32 s | 8 short steps. |
| [`SHA256SUMS.txt`](https://github.com/AnshuvaGitrepo/sakhi/releases/latest) | Checksums of all files | The in-app updater checks the APK against this list. |

## Features

**Predictions that learn**
- Period, fertile window and ovulation predictions that learn from the cycles you log.
- For irregular cycles Sakhi shows a date range instead of one date.

**Today, diary and calendar**
- Today: days to the next period, day of period, late warning, cycle day, phase, chance of pregnancy and a daily tip.
- Daily diary: flow, product (pad, cloth, cup, tampon, period underwear), 16 symptoms, 9 moods, discharge, intimacy, pill taken, water, weight, temperature (°F/°C) and notes.
- Colour-coded calendar with the next 6 predicted periods.

**Insights**
- Averages, variation, a cycle history chart and top symptoms.
- Health check (PCOS and thyroid hints, long periods, missed period), a "Plan ahead" date checker, iron-rich Indian foods, cramp relief, and when to see a doctor.

**Reminders**
- **2 days before, 1 day before and on the day** of the period, late period, fertile window, ovulation, pad or cup change, daily pill and daily diary.
- Discreet mode hides the word "period" in notifications.

**Privacy and data**
- 4-digit PIN app lock, backup and restore to a file you choose, delete all data.

**Updates from inside the app** (new in 1.1.0)
- *Check for updates* reads the latest release here, downloads the APK inside the app and checks it: checksum, package, version and signing key.
- Then Android's own installer asks you to tap **Update**. An optional weekly check is off by default.

<table>
  <tr>
    <td align="center"><img src="docs/screenshots/today.png" alt="Today screen" width="240"><br><sub>Today</sub></td>
    <td align="center"><img src="docs/screenshots/calendar.png" alt="Calendar" width="240"><br><sub>Calendar with predictions</sub></td>
    <td align="center"><img src="docs/screenshots/day.png" alt="Day diary" width="240"><br><sub>Daily diary</sub></td>
  </tr>
  <tr>
    <td align="center"><img src="docs/screenshots/insights.png" alt="Insights" width="240"><br><sub>Insights</sub></td>
    <td align="center"><img src="docs/screenshots/settings.png" alt="Settings" width="240"><br><sub>Settings and reminders</sub></td>
    <td align="center"><img src="docs/screenshots/onboarding.png" alt="First-time setup" width="240"><br><sub>First-time setup</sub></td>
  </tr>
  <tr>
    <td align="center"><img src="docs/screenshots/today-hindi.png" alt="Today screen in Hindi" width="240"><br><sub>हिन्दी</sub></td>
    <td align="center"><img src="docs/screenshots/today-bengali.png" alt="Today screen in Bengali" width="240"><br><sub>বাংলা</sub></td>
    <td align="center"><img src="docs/screenshots/update-checked.png" alt="Update checked and ready" width="240"><br><sub>Update checked and ready to install</sub></td>
  </tr>
</table>

## Install

1. Download `Sakhi-Period-Tracker-v1.1.1.apk` from the [latest release](https://github.com/AnshuvaGitrepo/sakhi/releases/latest) on your phone.
2. Open it. If Android asks, allow installs from that app (your browser or Files), then tap **Install**.
3. If Play Protect says "Unsafe app blocked", tap **More details**, then **Install anyway**. This message is normal for apps that don't come from the Play Store.
4. Already have an older Sakhi? Install on top of it. **Never uninstall first**, because that deletes your data.

**Updating later:** from 1.1.0 on, open **Settings › App updates › Check for updates**. The first time, Android asks you to allow "Install unknown apps" for Sakhi.

To check the file yourself: `sha256sum Sakhi-Period-Tracker-v1.1.1.apk` must match `SHA256SUMS.txt`, and `apksigner verify --print-certs` must show certificate SHA-256 `6bb2ba8b597f4d7a4cbfca4cfd3edd913d761bee6c91d9285ceb60b38794f4f9`.

## Build from source

Requirements: JDK 17 or newer and the Android SDK (build-tools 36.x, platform android-35 or newer). The tests and media scripts also need Playwright with Chromium, Pillow, OpenCV, numpy, ffmpeg and the Poppins font.

```bash
ANDROID_HOME=~/Android/Sdk bash scripts/build.sh                   # Linux/macOS
powershell -ExecutionPolicy Bypass -File scripts\build.ps1          # Windows
```

Both scripts check that the version in the manifest matches `app.js`, then compile, dex, zip-align and sign with your release key (`keystore/sakhi-release.jks`, which is not in this repo). The keystore password comes from `SAKHI_KS_PASS`, or the script asks for it. A different key would block updates for everyone. Details: [docs/BUILD.md](docs/BUILD.md).

## Project layout

| Path | What it is |
| --- | --- |
| `app/AndroidManifest.xml` | Permissions, components, versions |
| `app/assets/` | The whole app UI: `index.html`, `style.css`, `app.js` (logic, cycle engine, reminders, updates), `i18n.js` (English, Hindi, Bengali) |
| `app/src/com/anshuva/sakhi/` | Small Java shell: WebView host, alarms and notifications, and the in-app updater (`Updater.java`, the only network code) |
| `app/res/` | Launcher and notification icons, theme, strings |
| `scripts/` | Build scripts, icon generator, tests (`tests/flows.py`, `tests/updates.py`, `tests/shot.py`) and video scripts |
| `docs/` | [Architecture](docs/ARCHITECTURE.md) · [Build](docs/BUILD.md) · [Features](docs/FEATURES.md) · [Privacy & security](docs/PRIVACY-SECURITY.md) · [Testing](docs/TESTING.md) · [Changelog](docs/CHANGELOG.md) · [Roadmap](docs/ROADMAP.md), plus the sources of the PDF brief and update guide |

## Testing

- `scripts/tests/updates.py`: 39 of 39 checks passed. They cover the exact permission list, that only the updater can use the network, the GitHub-only host list, a WebView blocked from the network, the update screens in all three languages with a mocked updater, and that the backup date survives a restart.
- `scripts/tests/flows.py`: onboarding, late period, start and end a period, day log, plan ahead, PIN lock, backup import and the Back button, with `errors: []`. Its output is identical to version 1.0.1.
- Translation-key check: every key exists in English, Hindi and Bengali.
- The APK is built, signed with the release key (v2 and v3 schemes), zip-aligned and verified with `apksigner`.
- **Real-phone update test:** passed on a physical phone. Sakhi 1.1.0 found 1.1.1 under *Check for updates*, downloaded and checked it, and Android installed it. All data was kept, and About showed 1.1.1.
- **Limits:** the automated tests run the screens in Chromium with a mocked Android side. The real-phone test covered the normal update path on one phone. The refusal paths (wrong checksum, wrong signing key, an older version) are checked in code but haven't been triggered on a phone.

## Privacy and security

- Everything you log stays in the app's private storage on the phone. There's no account, analytics, ads, crash reporting or cloud backup (`allowBackup="false"`).
- **Internet is used only for updates:** the updater reads this repo's releases on GitHub, over HTTPS, from GitHub's hosts only (each redirect is checked). It sends nothing about you, only the label `Sakhi/<version>`. The app's screens are blocked from the network.
- Permissions: notifications, run at start-up and exact alarms (Android 12 only) for reminders; vibrate; internet for updates; and "install unknown apps", used only for Sakhi's own checked update, which you confirm each time.
- Full details are in [docs/PRIVACY-SECURITY.md](docs/PRIVACY-SECURITY.md) and the Privacy and Security Brief in each release.

**Disclaimer:** predictions are estimates. Sakhi is not a medical device and must not be used as contraception.

## Version history

| Version | Changes |
| --- | --- |
| 1.1.1 | Test release for the in-app updater (no feature changes); the 1.1.0 guides still apply |
| 1.1.0 | In-app updates from GitHub Releases, checked before install; optional weekly check; backup date kept after a restart |
| 1.0.1 | WebView usage metrics and Safe Browsing look-ups turned off |
| 1.0.0 | First release: onboarding, Today, Calendar, Insights, diary, reminders, PIN lock, backup, in English, Hindi and Bengali |

See [docs/CHANGELOG.md](docs/CHANGELOG.md) for details and [docs/ROADMAP.md](docs/ROADMAP.md) for what's next.

## License

[MIT](LICENSE) © 2026 AnshuvaGitrepo. The PDF guides use the Poppins and Inter fonts (SIL Open Font License 1.1).

<p align="center">
  <img src="docs/sakhi.png" alt="Sakhi logo" width="72"><br>
  <sub>Prepared by Anshuva Samanta</sub>
</p>
