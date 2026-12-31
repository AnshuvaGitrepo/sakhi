# Changelog

## 1.1.1 — 2026-12-31 (versionCode 4)
- Test release for the in-app updater: install 1.1.0, then update to 1.1.1 from **Settings › App updates › Check for updates**. No feature changes.
- The 1.1.0 privacy brief, update guide and video still apply.

## 1.1.0 — 2026-12-31 (versionCode 3)
- **In-app updates** (Settings › App updates): *Check for updates* reads Sakhi's latest GitHub release; *Download
  update* fetches the APK inside the app; the file is checked (SHA-256 vs `SHA256SUMS.txt`, package, newer version,
  same signing key) before Android's installer asks you to tap Update. Your data is kept.
- Optional weekly check, off by default; "Sakhi updated to v…" message after an update. Texts in English, Hindi and Bengali.
- New permissions: `INTERNET` (used only by the updater, GitHub hosts only, no data sent) and
  `REQUEST_INSTALL_PACKAGES`. The WebView itself is blocked from the network.
- Build scripts no longer contain a default keystore password.
- Fix: the date of the last backup was forgotten every time the app restarted ("Last backup: never").
- APK SHA-256 `d3ef7cf9af42fc6c42f98ac24b569260c39b8e58f5451d70486262a67bcaf527`.

## 1.0.1 — 2026-12-18 (versionCode 2)
- Opted out of Android WebView metrics (`android.webkit.WebView.MetricsOptOut = true`).
- Turned off WebView Safe Browsing look-ups (`EnableSafeBrowsing = false`); no websites are ever loaded.
- Installs over 1.0.0 and keeps data. Same signing key.
- APK SHA-256 `1e8281007e40ba88a565add902dbf72d4d021b6315f49acf5419565ed2b72f05`.

## 1.0.0 — 2026-12-18 (versionCode 1)
- First release: onboarding, Today, Calendar, Insights, Settings in English, Hindi and Bengali.
- Cycle engine with learning averages, late handling, irregular-cycle ranges, fertile window and ovulation.
- Day diary with Indian-context options (cloth, cup, °F temperature).
- Reminders: 2 days before, 1 day before and on the day; late, fertile, ovulation, pad/cup change, pill,
  diary; discreet mode; reschedule after boot.
- PIN lock, JSON backup/restore through Android's file picker, delete all data.
- "Last day of this period" and "Still on my period" handling.
- No INTERNET permission, cloud backup disabled.

## Documents & media
- 2026-12-18: User Guide (PDF, 15 pages), tutorial video (MP4, 2:09), Privacy & Security
  Brief (PDF, 8 pages).
- 2026-12-31: Project packaged for development: docs/, portable build scripts incl. Windows `build.ps1`,
  project-relative test and media scripts.
