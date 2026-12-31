# Privacy & security

The user-facing version is the Privacy and Security Brief PDF attached to each GitHub release (source:
`docs/privacy-brief-source.html`). This file is the developer checklist. **Any change that breaks a line
below must be called out to the owner and reflected in the brief.**

## Guarantees and how they're enforced

| Guarantee | Enforced by |
|---|---|
| Your data never leaves the phone | Nothing sends app data anywhere. Since 1.1.0 the only network use is the in-app updater (`Updater.java`), which sends no data: only a GET with the label `Sakhi/<version>` |
| Internet only for updates | `INTERNET` permission (1.1.0) is used only by `Updater.java`: HTTPS only, allow-list `api.github.com`, `github.com`, `objects.githubusercontent.com`, `release-assets.githubusercontent.com`, checked on every redirect; only `AnshuvaGitrepo/sakhi` releases |
| Updates only when the user wants | Manual *Check for updates*; the weekly check is off by default and only reports a new version, nothing downloads by itself |
| Update file is checked before install | SHA-256 must match the release's `SHA256SUMS.txt`, the package must be `com.anshuva.sakhi`, the versionCode higher, and the signing certificate the same as the installed app (Android 9+). Android's installer then asks the user |
| WebView has no network | `setBlockNetworkLoads(true)` plus `shouldInterceptRequest` answering every non-asset request with nothing |
| No network code in the page | No `fetch`, `XMLHttpRequest`, `WebSocket`, `sendBeacon` or remote URLs in `app/assets/`; network APIs appear only in `Updater.java` (checked by `scripts/tests/updates.py`) |
| No third-party code | No libraries; the dex contains only `com.anshuva.sakhi` classes |
| WebView loads only local pages | `shouldOverrideUrlLoading` blocks anything outside `file:///android_asset/` |
| No WebView telemetry | `<meta-data android.webkit.WebView.MetricsOptOut=true>` and `EnableSafeBrowsing=false` (v1.0.1) |
| No cloud backup | `android:allowBackup="false"` (Android 12+ device-to-device migration still copies data) |
| Minimal permissions | `POST_NOTIFICATIONS`, `RECEIVE_BOOT_COMPLETED`, `SCHEDULE_EXACT_ALARM` (maxSdk 32), `VIBRATE`, and since 1.1.0 `INTERNET` (updater only) and `REQUEST_INSTALL_PACKAGES` (to hand Sakhi's own checked update to Android's installer) |
| Private notifications | `VISIBILITY_PRIVATE` with a public version showing only "Sakhi"; optional discreet text |
| PIN never stored | Only SHA-256(`'sakhi-salt:' + pin`) is stored |
| Tamper evidence | v2 + v3 APK signatures with a fixed key |

## Audit commands

```bash
BT=$ANDROID_HOME/build-tools/36.1.0; APK=release/Sakhi-Period-Tracker-v1.1.0.apk
$BT/aapt2 dump permissions $APK                     # exactly the 6 permissions above
grep -nE "fetch\(|XMLHttpRequest|WebSocket|sendBeacon|https?://" app/assets/*.js app/assets/*.html   # expect nothing
$BT/dexdump -d $APK | grep -oE "Ljava/net/[A-Za-z]+|Ljavax/net/[A-Za-z/]+|Landroid/net/[A-Za-z]+" | sort | uniq -c   # java/net only from Updater (URL, HttpURLConnection)
python scripts/tests/updates.py                      # static network checks + update screens
$BT/apksigner verify --print-certs $APK
```

## Known limits (stated honestly in the brief)
- The PIN locks the UI only; the data file isn't encrypted by the app.
- Backup files are plain JSON.
- The recent-apps thumbnail can show the last screen (no `FLAG_SECURE`).
- Uninstall, a factory reset or a lost phone without a backup means the data is lost.
- Sideloaded app: Play Protect shows an "unknown app" warning. Updates come from GitHub through *Check for updates*; Android asks to allow "Install unknown apps" once, and the user confirms every install.
- Checking for updates shows GitHub the phone's IP address and the time, like any website visit (no app data is sent).
- `BootReceiver` is exported; another app could trigger a harmless alarm reschedule.

## Do not
- use the INTERNET permission for anything except `Updater.java` and Sakhi's own GitHub releases (no analytics, crash reporting, sync, fonts or CDNs)
- add location, contacts, storage, camera, microphone, account or AD_ID permissions
- take the update download URL from the page, add hosts to `Updater.HOSTS` without need, or skip any of the update checks
- load remote fonts, scripts, images or iframes
- log personal data (`console.log` of state, `Log.d` of JSON)
- enable `setWebContentsDebuggingEnabled(true)` in a release build
- weaken `shouldOverrideUrlLoading`
