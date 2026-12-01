# Auto Clipoda Desktop (Windows .exe)

Clipoda is a high-precision video subtitle frame capture desktop application built with **React 18**, **Vite**, and **Electron**.

## Built Deliverables (Windows x64)

The standalone portable executable is saved directly in your **Downloads** folder:
- **Direct Path**: [`/home/solitude/Downloads/Clipoda.exe`](file:///home/solitude/Downloads/Clipoda.exe) (~78 MB)
- Also in project folder: [`desktop/dist-electron/Clipoda 1.0.0.exe`](file:///home/solitude/Desktop/Micro%20Saas/Apps/clipoda/desktop/dist-electron/Clipoda%201.0.0.exe)

**How to Share**:
Send `Clipoda.exe` to anyone on Windows (USB, Google Drive, Telegram, email). The recipient does **NOT** need to install Node.js, Python, or anything else. Just double-click to run!

---

## Features

- **Exact Handybox Clipoda Functionality**:
  - Load local video files (`.mp4`, `.webm`, `.mov`, `.mkv`).
  - **SRT, WebVTT, and TXT File Support**:
    - Import `.srt`, `.vtt`, or `.txt` script files.
    - TXT files automatically parse dialogue blocks separated by newline gaps into **Line 1**, **Line 2**, etc., distributing timestamps evenly across the video duration.
  - Quick **Paste Subtitles / Script Modal** with sample SRT and TXT templates.
  - Rate stepper: sample 1 to 5 frames per second within each dialogue duration.
  - Millisecond-accurate timestamp screenshot extraction using HTML5 video and canvas.
  - Interactive gallery viewer with horizontal navigation, arrow keys, and aspect-ratio handling.
  - Quick jump subtitle filter / line search.
  - Fullscreen lightbox mode.
  - Export all extracted frames as a `.zip` archive or save individual frames.
  - Dark / Light mode toggle with modern Vercel Geist design system.

---

## Development & Building

```bash
cd desktop

# Install dependencies
npm install

# Start development preview
npm run dev

# Run in Electron desktop window (local Linux/Mac/Windows)
npm run electron

# Cross-compile Windows .exe binaries
npm run dist:win
```
