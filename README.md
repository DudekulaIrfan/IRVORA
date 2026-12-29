# IRVORA – The Challenge Arena

> **Think Fast. Play Smart. Reach the Next Level.**

**IRVORA – The Challenge Arena** is a cross-platform interactive gaming platform featuring multiple game categories, intelligent procedurally-generated challenges, difficulty-based progression, independent local player profiles, offline score tracking, achievements, and responsive gameplay for desktop and mobile — with **zero online accounts, zero passwords, and zero external services required to play**.

### ▶️ [Play IRVORA now](https://01a2c05c-9ad1-73ac-a4c5-27598b332842.arena.site/)

**Live Game:** https://01a2c05c-9ad1-73ac-a4c5-27598b332842.arena.site/

---

## About the Project

IRVORA puts a complete challenge arena on your device: jump into **Puzzle, Memory, Logic, and Speed** challenges across **Easy, Medium, and Difficult** modes, build your own local player profile just by entering a name, and keep progressing completely offline. Every player's scores, best results, settings, achievements, and history stay separate on the device — no sign-up, no cloud account, and no connection needed.

On the web, player data is stored in **IndexedDB**; inside the Android app (Capacitor), the same data lives in a private **native SQLite** database — so the experience is identical everywhere, and your progress never leaves your device unless you explicitly export a backup.

## Features

- 🎮 **Four game categories** — Puzzle, Memory, Logic & Speed
- 🎚️ **Difficulty-based gameplay** — Easy, Medium & Difficult modes with level progression
- 🔁 **Procedurally generated challenges** — fresh challenges generated over time
- 👤 **Name-only local profiles** — type a name to create or resume a personal profile; multiple players can share one device, each with fully independent progress
- 💾 **Offline-first local storage** — IndexedDB on the web, native SQLite in the Android app, with identical data models
- 🏆 **Scores, best scores, statistics, achievements & game history** — tracked per player
- 📂 **Profile backup & restore** — export/import player JSON backups in every browser, plus an optional organized `Documents/IRVORA` data folder on desktop Chrome/Edge
- 📱 **Responsive web + Android app** — desktop browsers, mobile browsers (Android & iOS/iPadOS), and a Capacitor Android APK (`com.irvora.challengearena`)
- ✈️ **Works completely offline** — no Google login, no external accounts, no Supabase/cloud dependency

## Technology Stack

| Layer | Technology |
|---|---|
| UI | React 19.2.6 + React DOM 19.2.6 |
| Language | TypeScript 5.9.3 |
| Build tool | Vite 7.3.7 (`vite-plugin-singlefile`), `@vitejs/plugin-react` |
| Styling | Tailwind CSS 4.1.17 (`@tailwindcss/vite`), `tailwind-merge`, `clsx` |
| Animation / icons | Framer Motion 15, Lucide React 1.96 |
| Native bridge | Capacitor 7.6.11 — `@capacitor/app`, `@capacitor/keyboard`, `@capacitor/splash-screen`, `@capacitor/status-bar` |
| Web storage | IndexedDB (`IRVORA_LOCAL_DATABASE`, 11 object stores) |
| Android storage | Native SQLite via Capacitor (`IrvoraSqlitePlugin`, `irvora.db`, same 11 tables) |
| Assets tooling | Sharp (icon generation) |

## Project Structure

```
IRVORA/
├── index.html            # App shell — title, meta, PWA links, loads /src/main.tsx
├── package.json          # Dependencies & scripts (dev / build / preview)
├── package-lock.json     # Locked dependency versions
├── vite.config.ts        # Vite + React + Tailwind config (@ → src alias)
├── tsconfig.json         # TypeScript configuration
├── capacitor.config.ts   # Capacitor app config (com.irvora.challengearena)
├── ANDROID_BUILD.md      # Storage architecture + Android APK build guide
├── README.md             # This file
└── .gitignore
```

> **Repository contents — initial upload:** This first commit publishes the project configuration and documentation files listed above. The application source folders referenced by these files (`src/`, `public/` icons & manifest, `android/`, `scripts/`) are part of the full project and will be added in follow-up commits. The live demo above is playable today; the local build commands below apply in full once those folders are present.

## Installation

```bash
git clone https://github.com/<your-username>/IRVORA.git
cd IRVORA
npm install
npm run dev        # start the Vite dev server
```

## Build Instructions

**Web (production build):**

```bash
npm run build      # outputs the single-file production build to dist/
npm run preview    # preview the production build locally
```

**Android APK (Capacitor, JDK 21 + Android SDK 35):**

```bash
npm install
npm run build
node scripts/make-android-icons.mjs
npx cap sync android

export JAVA_HOME=/path/to/jdk-21
export ANDROID_HOME=/path/to/android-sdk
cd android
./gradlew assembleDebug --no-daemon
# Debug APK: android/app/build/outputs/apk/debug/app-debug.apk
```

See **[ANDROID_BUILD.md](ANDROID_BUILD.md)** for the full guide, including opening the project in Android Studio and installing the APK on a phone.

## Local Storage Architecture

| Platform | Storage engine | Database |
|---|---|---|
| Desktop & mobile browsers | IndexedDB (`src/lib/storage/idbDriver.ts`) | `IRVORA_LOCAL_DATABASE` |
| Android APK (Capacitor) | Native Android SQLite (`IrvoraSqlitePlugin` + `src/lib/storage/sqliteDriver.ts`) | `irvora.db` (private app storage) |

Both use the **same 11 stores/tables**: `PLAYER_PROFILES`, `PLAYER_SETTINGS`, `GAME_SESSIONS`, `LEVEL_ATTEMPTS`, `LEVEL_COMPLETIONS`, `BEST_SCORES`, `PLAYER_ACHIEVEMENTS`, `PLAYER_STATISTICS`, `PLAYER_PROGRESSION`, `GAME_HISTORY`, and `DATABASE_METADATA` — with foreign keys, unique constraints, indexes, and ACID transactions on SQLite.

Player data is **device-local only**: profiles are matched case-insensitively by name, each name restores its own independent progress, and no player database or scores are stored in this repository. Local name-only profiles are convenience profiles, not password-protected accounts — anyone using the device can switch to an existing name.

## Platforms

- **Desktop browsers** (Chrome/Edge/Firefox/Safari)
- **Mobile browsers** — Android Chrome, iOS/iPadOS Safari
- **Android app (APK)** via Capacitor — package `com.irvora.challengearena`, min SDK 23 / target & compile SDK 35, portrait & landscape

Known limitations: the optional *Documents folder* backup uses the File System Access API (desktop Chrome/Edge only — JSON export/import works everywhere), and building the Android APK requires JDK 21 and the Android SDK.

## Screenshots

*Screenshots coming soon — add real captures of the game here.*

## Future Improvements

- Publish the remaining source folders (`src/`, `public/`, `android/`, `scripts/`) to this repository
- Add real gameplay screenshots and a short demo GIF to this README
- Select and add an open-source license
- Add automated tests and CI build checks

## License

No license has been selected yet — all rights reserved by the project owner unless and until a `LICENSE` file is added to this repository.

## Project Information

- **Project:** IRVORA – The Challenge Arena
- **Type:** Interactive Gaming Platform
- **Developer:** Project owner
- **Live Demo:** https://01a2c05c-9ad1-73ac-a4c5-27598b332842.arena.site/
- **Source Code:** This GitHub repository
