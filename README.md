# Auto Clipoda 🎬

> Extract video screenshots accurately synced to SRT / WebVTT subtitle timestamps with customizable frames-per-second and interactive horizontal swipe review.

Clipoda is a standalone Expo React Native application extracted directly from HandyBox. It enables creators, animators, video editors, and language learners to pair any video with an SRT / VTT subtitle file to automatically generate precise, timestamp-accurate screenshots for every single dialogue line.

---

## ✨ Features

- 📹 **Video Input**: Select video from device gallery or document picker with automatic caching for high-accuracy frame seeking.
- 📝 **Subtitle Input**:
  - Load `.srt` or `.vtt` files directly from device storage.
  - Quick **Paste Subtitles** modal with built-in sample SRT template.
- ⚡ **Variable Rate (1 to 5 shots/sec)**:
  - Default: 2 screenshots per second.
  - Adjustable from 1 shot/sec up to 5 shots/sec.
- ⏱️ **Timestamp-Accurate Extraction**:
  - Uses patched `expo-video-thumbnails` with `OPTION_CLOSEST` keyframe seeking for millisecond accuracy.
- 🖼️ **Interactive Review Viewer**:
  - Google Photos-style horizontal swipe to view all frames of a dialogue line.
  - Dynamic aspect ratio calculation supporting 16:9, 9:16 vertical shorts/reels, 1:1 square, and custom dimensions.
  - Double-tap any screenshot to view in full screen.
  - Previous / Next dialogue navigation buttons.
- 🔍 **Search & Jump**:
  - Filter and jump to any line instantly by searching subtitle text or timestamp.
- 🔔 **Silent Progress Notification**:
  - Background notification drawer updates progress at 10% milestone increments without sound spam.
- 🌓 **Geist Dark & Light Themes**:
  - Clean, minimal Vercel Geist design system with instant dark/light toggle.

---

## 🚀 Getting Started

### Prerequisites

- Node.js (>= 18)
- npm or yarn
- Expo Go app on your phone OR an Android / iOS emulator

### Installation

```bash
# Navigate to the app directory
cd "/home/solitude/Desktop/Micro Saas/Apps/clipoda"

# Install dependencies (automatically applies patches via postinstall)
npm install
```

### Running the App

```bash
# Start Expo development server
npx expo start

# For Android
npx expo start --android

# For Web
npx expo start --web
```

---

---

## 📦 Downloads & Builds

### 📱 Android APK (Expo EAS)
- **Local Download File**: [`/home/solitude/Downloads/Clipoda.apk`](file:///home/solitude/Downloads/Clipoda.apk) (~30 MB)
- **Cloud Direct Download URL**: [Clipoda-v1.0.0.apk (EAS Artifact)](https://expo.dev/artifacts/eas/bAcQ90duqtEG4jyvCyxT0hGKyZz9-2Pdimnhwg8D1iY.apk)
- **EAS Build Page**: [Build 3dd9299a-cbf7-42ec-8fdb-dd475831d296](https://expo.dev/accounts/nitinkumbhares-team/projects/clipoda/builds/3dd9299a-cbf7-42ec-8fdb-dd475831d296)

### 💻 Windows Desktop (.exe)
- **Direct Downloads Path**: [`/home/solitude/Downloads/Clipoda.exe`](file:///home/solitude/Downloads/Clipoda.exe) (~78 MB)
- **Desktop Shortcut Executable**: [`/home/solitude/Desktop/Clipoda.exe`](file:///home/solitude/Desktop/Clipoda.exe) (~78 MB)
- **Standalone Portable Executable**: [`desktop/dist-electron/Clipoda 1.0.0.exe`](file:///home/solitude/Desktop/Micro%20Saas/Apps/clipoda/desktop/dist-electron/Clipoda%201.0.0.exe) (~78 MB)
- **Pre-packaged Zip**: [`desktop/dist-electron/Clipoda-1.0.0-win.zip`](file:///home/solitude/Desktop/Micro%20Saas/Apps/clipoda/desktop/dist-electron/Clipoda-1.0.0-win.zip) (~110 MB)
- **Unpacked Folder**: [`desktop/dist-electron/win-unpacked/`](file:///home/solitude/Desktop/Micro%20Saas/Apps/clipoda/desktop/dist-electron/win-unpacked)

### 🐧 Linux Desktop (AppImage & Desktop Launcher)
- **Desktop Clickable Icon**: [`/home/solitude/Desktop/Clipoda.desktop`](file:///home/solitude/Desktop/Clipoda.desktop) *(Double-click on desktop to launch)*
- **AppImage Standalone**: [`/home/solitude/.local/share/clipoda/Clipoda.AppImage`](file:///home/solitude/.local/share/clipoda/Clipoda.AppImage) (~107 MB)
- **Dist Build Artifact**: [`desktop/dist-electron/Clipoda-1.0.0.AppImage`](file:///home/solitude/Desktop/Micro%20Saas/Apps/clipoda/desktop/dist-electron/Clipoda-1.0.0.AppImage) (~107 MB)

---

## 📁 Project Structure

```
clipoda/
├── assets/                  # App icons, splash screens, adaptive icons
├── desktop/                 # Windows Desktop Electron application
│   ├── assets/              # Desktop icon.ico and icon.png
│   ├── dist-electron/       # Built Windows executables (.exe and .zip)
│   ├── electron/            # Electron main & preload scripts
│   └── src/                 # React 18 + Vite frontend
├── patches/                 # Expo video thumbnail millisecond seeking patch
│   └── expo-video-thumbnails+9.0.3.patch
├── plugins/                 # Custom Expo config plugins
│   └── withOptimizedSize.js # Arm64 native build size optimization
├── src/
│   └── clipoda/
│       ├── components/
│       │   ├── ClipodaViewer.tsx        # Horizontal swipe canvas & line navigator
│       │   └── PasteSubtitlesModal.tsx  # Direct SRT/VTT pasting modal
│       ├── screens/
│       │   └── ClipodaTool.tsx          # Main tool screen with picker, stepper & list
│       ├── services/
│       │   └── clipodaService.ts        # SRT parser, frame extractor & notification manager
│       └── types.ts                     # TypeScript interfaces
├── App.tsx                  # Standalone App root with header & theme toggle
├── app.json                 # Expo configuration & permissions
├── metro.config.js          # Metro bundler config
├── package.json             # App dependencies & scripts
└── tsconfig.json            # TypeScript configuration
```
