# IRVORA – The Challenge Arena: Local Storage & Android APK Guide

**IRVORA** runs 100% offline-ready across **desktop browsers**, **mobile browsers (Android & iOS/iPadOS)**, and the **Android APK** — with **zero online accounts, zero Google login, and zero Supabase dependency**.

---

## 1. Local Storage Architecture

| Platform | Live Runtime Engine | Database Name | Stores / Tables |
|---|---|---|---|
| Desktop, Laptop, Android Chrome, iOS/iPadOS Safari | **IndexedDB** (`src/lib/storage/idbDriver.ts`) | `IRVORA_LOCAL_DATABASE` | 11 object stores (`PLAYER_PROFILES`, `PLAYER_SETTINGS`, `GAME_SESSIONS`, `LEVEL_ATTEMPTS`, `LEVEL_COMPLETIONS`, `BEST_SCORES`, `PLAYER_ACHIEVEMENTS`, `PLAYER_STATISTICS`, `PLAYER_PROGRESSION`, `GAME_HISTORY`, `DATABASE_METADATA`) |
| Android APK (Capacitor) | **Native Android SQLite** (`IrvoraSqlitePlugin.java` + `src/lib/storage/sqliteDriver.ts`) | `irvora.db` (private persistent app storage) | Exact same 11 relational SQLite tables with foreign keys, unique constraints, indexes, and ACID transactions |

### Multi-Player Profile Isolation
- Entering a name (e.g. `IRFAN`, `SALMA`) trims whitespace and matches case-insensitively (`normalizedName`).
- Returning to an existing name restores that player's internal `playerId` UUID and full independent progress, scores, best scores, achievements, settings, and history.
- Entering a new name creates a fresh profile without affecting any other player.
- **Note:** Local name-only profiles are device-local convenience profiles, not password-protected security accounts.

### Desktop Documents Folder & JSON Backup
- Inside **Profile & Backup**, browsers supporting the File System Access API (Desktop Chrome/Edge) display **SELECT IRVORA DATA FOLDER** so you can explicitly choose/create an `IRVORA` folder inside `Documents` and save organized files across `Database/`, `Players/`, `Scores/`, `Progress/`, and `Backups/`.
- All browsers (including Safari on iOS/iPadOS, Firefox, and mobile Chrome) also support **Export My Profile JSON**, **Export All Players JSON**, and **Import Backup File** with safe non-destructive merge or skip-existing options.

---

## 2. Android APK Details (`com.irvora.challengearena`)

| Property | Value |
|---|---|
| Application Name | **IRVORA – The Challenge Arena** |
| Package Identifier | **`com.irvora.challengearena`** |
| Min / Target / Compile SDK | **23 / 35 / 35** |
| Capacitor Version | **7.6.11** |
| Native SQLite Plugin | `com.irvora.challengearena.IrvoraSqlitePlugin` (`irvora.db`) |
| Permissions | `INTERNET` (WebView asset support; gameplay & local SQLite work 100% offline) |
| Orientation | Portrait & Landscape (`screenOrientation="unspecified"`) |
| Debug APK Path | `android/app/build/outputs/apk/debug/app-debug.apk` |
| Convenient Copies | `IRVORA-challenge-arena-debug.apk` (project root) & `dist/IRVORA-challenge-arena-debug.apk` |

### Build from Source / Open in Android Studio

```bash
npm install
npm run build
node scripts/make-android-icons.mjs
npx cap sync android

export JAVA_HOME=/path/to/jdk-21
export ANDROID_HOME=/path/to/android-sdk
cd android
./gradlew assembleDebug --no-daemon
```

Or open the `./android` folder in **Android Studio** (Gradle JDK set to **21**) and click **Run ▶** or **Build → Build APK(s)**.

### Install on an Android Phone
```bash
adb install -r IRVORA-challenge-arena-debug.apk
```
Or copy `IRVORA-challenge-arena-debug.apk` directly to your phone, tap it, and allow installation from this source.
