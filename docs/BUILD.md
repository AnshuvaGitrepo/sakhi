# Building & releasing

Sakhi builds with the raw Android SDK tools (aapt2 → javac → d8 → zipalign → apksigner). No Gradle is needed.

## Requirements

| Tool | Version | Notes |
|---|---|---|
| JDK | 17 or 21 | `javac` on PATH |
| Android SDK build-tools | **36.1.0** | d8 from 34.x crashes on JDK 21 |
| Android SDK platform | android-35 | provides `android.jar` (compile only; targetSdk stays 34) |

Install with Android Studio's SDK Manager, or:
```bash
sdkmanager "build-tools;36.1.0" "platforms;android-35"
```

## Build

```bash
ANDROID_HOME=~/Android/Sdk bash scripts/build.sh
```
```powershell
powershell -ExecutionPolicy Bypass -File scripts\build.ps1            # uses %LOCALAPPDATA%\Android\Sdk
powershell -ExecutionPolicy Bypass -File scripts\build.ps1 -Sdk <path to your Android SDK>
```
Both scripts:
1. check that `versionName` in the manifest equals `VERSION` in `app.js`
2. compile and link resources and assets, compile Java (source/target 8), dex with `--min-api 24`
3. zipalign, then sign with `keystore/sakhi-release.jks` (alias `sakhi`, v2 + v3 schemes)
4. print the signer certificate, the permission list and the APK SHA-256
5. write `release/Sakhi-Period-Tracker-v<version>.apk`

The keystore password comes from `SAKHI_KS_PASS`; if it is not set, the script asks for it. There is no default, and the password is never written into the repo. Intermediate files go to `build/apk/`.

## Release checklist

1. Bump `versionCode` (+1) and `versionName` in `app/AndroidManifest.xml`, and `var VERSION` in `app/assets/app.js`.
2. Add an entry to `docs/CHANGELOG.md`.
3. Run the tests (`docs/TESTING.md`).
4. Build. Confirm the permission list is exactly the 6 in `docs/PRIVACY-SECURITY.md` (INTERNET only for the updater) and the signer SHA-256 is
   `6bb2ba8b597f4d7a4cbfca4cfd3edd913d761bee6c91d9285ceb60b38794f4f9`.
5. Install over the previous version (`adb install -r …`) and confirm the data survives.
6. Update the fingerprint table in `README.md` and in the privacy brief (`docs/privacy-brief-source.html`,
   page 8), then re-render the PDF (see below).
7. Publish as a normal (not draft, not pre-release) GitHub Release of `AnshuvaGitrepo/sakhi`, tag `vX.Y.Z`, marked
   *Latest*, with exactly one `.apk` and a `SHA256SUMS.txt` that lists it. File names without spaces. The in-app
   updater reads `/releases/latest`, which skips drafts and pre-releases.

## Debugging on a phone

The release build doesn't enable WebView remote debugging. For a local debug build, temporarily add this in
`MainActivity.onCreate` before `loadUrl`:
```java
WebView.setWebContentsDebuggingEnabled(true);
```
Then open `chrome://inspect` on the PC with the phone connected over USB. **Remove the line before
release.** `adb logcat | grep -i sakhi` shows native logs.

## Regenerating assets

| What | Command | Needs |
|---|---|---|
| Icons | `python scripts/icon.py .` | `pip install cairocffi` |
| Privacy brief PDF | open `docs/privacy-brief-source.html` in Chrome → Print → Save as PDF (A4, margins none, background graphics on) | Poppins, Inter, Noto Color Emoji fonts; `logo.jpg`, `sakhi.png`, `q1-3.svg` next to it |
| User-guide screenshots | `python scripts/media/guide_shots.py` | Playwright |
| Tutorial video | `python scripts/media/vid_capture.py` then `python scripts/media/render.py`, then join the clips and add the soundtrack (below) | Playwright, OpenCV, Pillow, ffmpeg, Poppins (`FONT_DIR`; on Windows `%LOCALAPPDATA%/Microsoft/Windows/Fonts`) |
| Updating-the-app addendum PDF | Edge/Chrome headless print of `docs/updating-guide-source.html` (screenshots in `docs/updating/`, taken from video scene 8) | same fonts as the brief |

The 15-page User Guide is written in a separate document editor and is not part of this repo or its releases. Its 1.1.0 update chapter is the separate addendum `deliverables/Sakhi - Updating the app.pdf`.

Joining the video (render.py writes one clip per scene into `build/vbuild/`):
```bash
cd build/vbuild && ls *.mp4 | sort | sed "s/.*/file '&'/" > list.txt
ffmpeg -f concat -safe 0 -i list.txt -c copy joined.mp4
# soundtrack: the audio of the previous Sakhi-How-to-use.mp4, looped to the new length with a 2 s fade-out
ffmpeg -i joined.mp4 -stream_loop -1 -i old_audio.m4a -map 0:v -map 1:a -c:v copy -c:a aac -b:a 128k -af "afade=t=out:st=<len-2>:d=2" -t <len> -movflags +faststart ../../deliverables/Sakhi-How-to-use.mp4
```
The original soundtrack's source file is not in the repo; keep a copy of the audio before replacing the video.

## Why targetSdk 34

targetSdk 35 and newer force edge-to-edge drawing, so content would draw under the status bar. Before raising it,
handle window insets in `MainActivity` and the CSS.

## Why no Gradle?

It keeps the build tiny and dependency-free. If you migrate to Gradle/AGP, keep these: `minSdk 24`,
`targetSdk 34`, no AndroidX unless needed, the same signing config, and assets copied as they are.
