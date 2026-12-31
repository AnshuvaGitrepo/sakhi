# Features (v1.1.0)

## Onboarding (first launch)
Six steps: language (English / हिन्दी / বাংলা) → name (optional) → last period start → usual period length
(1–12) → usual cycle length (18–60, default 28) → "Get reminders?" (turns on period reminders and asks for
notification permission). The last period is filled in as period days.

## Today tab
- Ring hero: **N days** until the next period / **Today** / **Day N** of period / **N days late**; the ring
  shows progress through the cycle (red during a period, gold when late).
- Chips: cycle day, phase (menstrual, follicular, fertile, ovulation, luteal), chance of pregnancy (low,
  medium, high).
- With irregular cycles (3 or more cycles, SD of 4 days or more): "Expected between X and Y".
- Buttons: **Period started** · **Period ended** (shown while the period continues past today) · "Last day
  of this period" badge · **Still on my period** (within 2 days after the end) · **Log today** · **Another
  day?** (date picker).
- "Coming up" list (next period, fertile window, ovulation) and a phase-based tip (iron-rich foods, cramps,
  hygiene, cloth care, PMS).

## Day diary (tap a day or Log today)
Period day toggle; flow (spotting, light, medium, heavy); product (sanitary pad, cloth, menstrual cup,
tampon, period underwear); 16 symptoms; 9 moods; discharge (none, sticky, creamy, egg white, watery,
unusual); intimacy (none, protected, unprotected); pill taken; water (0–10 glasses); weight (kg);
temperature (°F or °C, label only; see ROADMAP); notes; **Delete this whole period**. Future dates can only
be viewed.

## Calendar tab
Month grid (week starts Sunday or Monday), swipe or ‹ › to change month. Colours: solid red = logged period,
dashed red = predicted period, light green = fertile, dark green = ovulation, gold ring = today, dot = logged
data. Below the grid: the next 6 predicted periods with their fertile windows.

## Insights tab
Average cycle and period, number of cycles logged, variation (±); health check alerts:
- average cycle < 21 days, or > 35 days (PCOS/thyroid hint)
- variation > 9 days across 3 or more cycles
- average period > 7 days
- more than 60 days since the last period started
- severe pain logged 3 or more times

Also: cycle history bar chart (last 6) and list (last 12), top 5 symptoms, **Plan ahead** (is a date in, near
(±2 days) or outside a period, or in the fertile window), and cards on iron-rich Indian foods, cramp relief
and when to see a doctor.

## Reminders (Settings)
| Reminder | Default | Details |
|---|---|---|
| Before period | **On**: 2 days before, 1 day before, on the day, 09:00 | chips for 3/2/1/0 days; next 3 predicted cycles |
| Late period | On | 2 and 5 days after the expected start |
| Fertile window starts | Off | next 4 cycles |
| Ovulation day | Off | next 4 cycles |
| Pad/cup change | Off | every 2–8 h (default 4) from 07:00 to 22:00 during the current period |
| Daily pill | Off | daily at the chosen time (21:00) |
| Daily diary | Off | daily at the chosen time (21:00) |
| Discreet mode | Off | title "Sakhi", body "You have a reminder." |
| Test notification | – | sends one now |

An orange bar appears when notifications are blocked; tapping it asks for permission or opens settings.

## Other settings
Name, language, "Learn from my history" (auto averages), cycle, period and luteal lengths, week start,
temperature unit, App lock (4-digit PIN + optional hint, re-locks after 60 s in the background, "Forgot
PIN?"), Save backup file / Restore from backup file (keeps the current PIN), Delete all data (double
confirmation), About (version, disclaimer, "Made with ❤️ by Anshuva").

## App updates (Settings, new in 1.1.0)
- **Check for updates** reads the latest release of Sakhi on GitHub. A newer version shows its number, size and
  release notes; **Download update** fetches the APK inside the app with a progress bar and a Cancel button.
- Before installing, Sakhi checks the file: its SHA-256 must match the release's `SHA256SUMS.txt`, it must be
  Sakhi, newer, and signed with the same key. If any check fails, the file is deleted and nothing is installed.
- **Install update** hands the file to Android's installer; the user taps **Update** and all data is kept.
  The first time, Android asks to allow "Install unknown apps" for Sakhi (one-time explainer and button).
- **Check weekly** (off by default) only tells the user when a new version is out; nothing downloads by itself.
- After an update, Sakhi shows "Sakhi updated to v…". No cycle data is ever sent when checking.

## Languages
All UI text, tips, health text and notifications exist in English, Hindi and Bengali (`app/assets/i18n.js`).
Dates use `en-IN`, `hi-IN` and `bn-IN` with Latin digits.

## Deliverables (attached to each GitHub release)
- `Sakhi-Privacy-and-Security-Brief-v<version>.pdf`: 8-page brief for safe installation (source: `docs/privacy-brief-source.html`)
- `Sakhi-Updating-the-app-v<version>.pdf`: 2-page guide to in-app updates (source: `docs/updating-guide-source.html`)
- `Sakhi-How-to-use-v<version>.mp4`: 2 min 32 s portrait tutorial (1080×1920, captions, music), 8 steps
- The 15-page illustrated User Guide (English) is kept by the owner and is not published here
