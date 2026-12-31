# Roadmap / backlog

## Next (agreed)
### Temperature tracking v2
Today the unit setting only changes the input label; values are stored as typed numbers with no unit.
- [ ] Store the unit with each value (e.g. `{ temp: 98.4, tempU: 'F' }`) and migrate old entries using the current `profile.tempUnit`.
- [ ] Convert displayed values when the unit setting changes (°C = (°F − 32) × 5/9), never overwriting the stored originals.
- [ ] Validate input: 95–105 °F or 35–40.5 °C; show an inline error and don't save values outside the range.
- [ ] Add a temperature trend chart in Insights (last 2–3 cycles, period days shaded).
- [ ] i18n keys for all new strings in en, hi and bn; extend `flows.py`.

## Ideas (not yet agreed)
- [ ] Bengali and Hindi versions of the User Guide PDF and the video captions.
- [ ] Optional "hide in recent apps" (`FLAG_SECURE`), off by default because it also blocks screenshots.
- [ ] Password-encrypted backup file (AES-GCM through WebCrypto, with the password never stored).
- [ ] Pregnancy mode (due date, week counter, reminders paused).
- [ ] Dark theme following the system.
- [ ] Home-screen widget showing days to the next period.
- [ ] Reminders for appointments or medicines entered by the user (no drug database).
- [ ] targetSdk 35+: handle edge-to-edge insets first (see docs/BUILD.md, "Why targetSdk 34").
- [ ] Optional Gradle/AGP build for Android Studio users.

## Done
- 1.1.0 (2026-12-31): in-app updates from GitHub Releases (see CHANGELOG), published at `AnshuvaGitrepo/sakhi`.
- 1.1.1 (2026-12-31): test release. **Real-phone test passed:** 1.1.0 updated itself to 1.1.1 from *Check for updates*, all data was kept, and About showed 1.1.1.

## Won't do
- Any online sync, account, analytics or ads (breaks the privacy promise). The internet is used only by the updater.
