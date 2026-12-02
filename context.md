# Auto Clipoda — Project Context

> Living handoff document for other models/contributors.  
> Last updated: **2026-12-02** (workspace: `/home/solitude/Desktop/Micro Saas/Softwares/auto clipoda`)

## 1) What this project is

**Auto Clipoda** is a desktop-first video workflow app (Electron + React + Vite) for creators/editors. It has two modes:

- **Video Mode** (default): segment a movie/video into clips, trim/merge clips, bind clips to script/dialogue lines, export locked clips.
- **Screenshot Mode**: extract timestamp-accurate frames from a video using subtitles/script, manually/auto bind frames to lines, export locked screenshots.

The current major feature is the **Semantic Auto-Lock / Matching Engine** (PRD): align script lines to audio/video and auto-suggest or auto-lock matching clips/frames.

## 2) Current status (as of 2026-12-02)

### Done
- **Rebrand**: Clipoda → Auto Clipoda. Custom logo generated via `scripts/generate_logo.py`; applied to app/web/desktop icons and headers.
- **Desktop UI**: exactly two tabs — **Video Mode** (first/default) and **Screenshot Mode**.
- **PRD Auto-Match engine implemented** (desktop):
  - **Step 1 (Whisper)**: cloud transcription via OpenAI/Groq-compatible API. Audio extracted locally with ffmpeg into compressed mono 16kHz MP3 chunks (10 min default) and uploaded to `/audio/transcriptions`.
  - **Script alignment**: monotonic DP alignment of script lines to Whisper segments; fallback word-position/proportional timing when timestamps unavailable.
  - **Step 2 (TwelveLabs)**: index video (Marengo, visual+audio model options) and search per line. v1.3 search uses `visual` + `audio` + `transcription` options; rank/transcript-overlap-derived semantic score (v1.3 response has no numeric `score`).
  - **Step 3 (Scoring/monotonic)**: combines temporal proximity + semantic relevance + timing reliability/quality; enforces monotonic sequence (line N+1 cannot precede N). Alternatives considered before snapping forward.
  - **Step 4 (Thresholds)**: `>=85%` auto-locks and saves; `65-84%` goes to Review Modal (not auto-locked); `<65%` left unbound/manual. Already-locked lines (`boundFrame`/`boundClip`) are skipped.
- **UI wiring**: Auto-Match button, progress UI, Review Modal, auto-save, full Undo (`Ctrl+Z` / Undo button), batch apply. Review modal supports frame and clip suggestions, thumbnail/preview, confidence, Approve/Lock, Reject/deselect, Select Alternative.
- **Video Mode subtitle UI restored**: subtitle/script picker, Paste, and Auto-Extract Embedded Subtitles are available in Video Mode too (script optional; clipper still works without script). "Auto-Segmented Movie Video Clipper" info box was removed per user request; Open Video Clipper button remains.
- **API key persistence fix**: Electron `file://` localStorage was unreliable on shutdown. Keys now persist in `~/.config/Auto Clipoda/ai-keys.json` (mode 600) and are exposed to renderer via preload `window.aiKeys`; services read file fallback; Settings modal saves to both localStorage and file.
- **Build/artifacts**: Linux AppImage built and copied to Desktop.

### Not fully verified / needs real-world validation
- **End-to-end real run** with actual Groq Whisper + TwelveLabs on a real movie/script has not been fully validated in this session (smoke tests and API-key validation only).
- **TwelveLabs v1.3 score semantics**: code derives a score from rank + transcript overlap; threshold behavior should be validated against real search results.
- **Long-video performance/memory**: audio chunks are base64-transferred over IPC; 10-min MP3 chunks are small (~1.8MB), but very long videos should be tested.
- **Offline matcher quality**: offline mode exists, but PRD-quality matching depends on cloud keys.

## 3) Repo / deployment state

- **Git repo**: yes, `master` locally.
- **Latest pushed commit**: `bdf3d26` — "Auto Clipoda: semantic auto-match engine, rebrand, subtitle UI restore".
- **Remotes**:
  - `origin`: `https://github.com/nitinkumbhare10/clipoda.git` (original)
  - `auto`: `https://github.com/nitinkumbhare10/clipoda_auto.git` (private, pushed)
- **Desktop artifact**: `/home/solitude/Desktop/Auto Clipoda.AppImage` (~107M, built 2026-12-01 20:19).
- **Desktop launcher**: `~/.local/share/applications/clipoda.desktop` → launches `/home/solitude/Desktop/Auto Clipoda.AppImage`, Name `Auto Clipoda`.
- **Working tree**: clean after push (verify with `git status`).

## 4) Tech stack / runtime

- **Desktop**: Electron 33, React 18, Vite 6, electron-builder 26.
- **Node**: v24.x used in environment.
- **Media tools**: ffmpeg/ffprobe available (`ffmpeg 7.0.2-static`).
- **Platform target**: Linux AppImage primary in this workspace; package also has win targets.
- **Storage**: IndexedDB for projects (`desktop/src/services/projectStorage.js`), localStorage + `ai-keys.json` for AI settings.

## 5) Key files

### Electron / IPC
- `desktop/electron/main.js` — BrowserWindow, ffmpeg trim/probe/extract subtitles, clip preview, VLC open, TwelveLabs upload proxy, **audio extraction IPC** `audio:extractForTranscription`, **AI key file IPC** `ai:getKeys`/`ai:saveKeys`.
- `desktop/electron/preload.js` — exposes `window.electronAPI` and `window.aiKeys`.

### Core app
- `desktop/src/App.jsx` — top-level state, mode/project flow, extraction/clipper launch, auto-match orchestration, review apply, undo stack, auto-save, modals.
- `desktop/src/components/VideoPickerCard.jsx` — video/script selection, mode switcher, FPS/segment controls, start buttons.
- `desktop/src/components/ClipodaViewer.jsx` — Screenshot Mode UI, Auto-Match/Undo/progress, bind frame, export locked screenshots.
- `desktop/src/components/ClipodaVideoClipper.jsx` — Video Mode UI, clip slicing/trim/merge, manual lock, Auto-Match/Undo/progress, export.
- `desktop/src/components/SubtitleLinesList.jsx` — script/line list UI.

### Auto-Match PRD
- `desktop/src/services/whisperService.js` — Whisper config/storage, key validation, audio chunk transcription, transcript alignment (`alignScriptLines`).
- `desktop/src/services/autoMatchEngine.js` — PRD pipeline: Whisper alignment → TwelveLabs candidates → scoring → monotonic pass → confidence thresholds; produces `suggestedFrame` or `suggestedClip`.
- `desktop/src/services/twelveLabsService.js` — TwelveLabs API key/index cache, create/upload/poll/search, frame/line matching helpers.
- `desktop/src/services/semanticMatcher.js` — offline/heuristic frame matcher (luma/timing). Used as fallback/comparison.
- `desktop/src/components/AutoMatchChoiceModal.jsx` — choose AI/Offline engine.
- `desktop/src/components/AutoMatchSettingsModal.jsx` — Whisper + TwelveLabs keys/settings, test/save.
- `desktop/src/components/SemanticReviewModal.jsx` — review suggestions, preview/thumbnail, alternatives, approve/reject/apply.
- `desktop/src/components/TwelveLabsSettingsModal.jsx` — legacy/specific TwelveLabs settings modal (still present; AutoMatchSettingsModal is primary for PRD flow).

### Media/data
- `desktop/src/services/frameExtractor.js` — screenshot extraction project creation.
- `desktop/src/services/subtitleParser.js` — parse/format SRT/VTT/TXT timings.
- `desktop/src/services/projectStorage.js` — IndexedDB save/load/list/delete; sanitizes `videoFile`.

### Styling/assets
- `desktop/src/styles/app.css`
- `desktop/src/assets/auto-clipoda-logo.png`
- `desktop/assets/icon.png`, `desktop/assets/icon.ico`
- `scripts/generate_logo.py`

## 6) Data shapes (important)

### Project
- Screenshot project: `{ id, type:'screenshots', videoName, videoFile, videoDurationMs, fps, lines, allFrames, aspectRatio, createdAt, ... }`
- Video clip project: `{ id, type:'video_clips', videoName, videoFile, videoDuration, subtitleFileName, lines, allFrames:[], segmentDuration, createdAt }`

### Line
- Common: `{ id:'line_N', index, startTimeMs, endTimeMs, formattedStart, formattedEnd, text }`
- Screenshot binding: `boundFrame`
- Video binding: `boundClip`

### boundClip (export/manual compatible)
```js
{
  startSec, endSec, formattedStart, formattedEnd, durationSec,
  clipNumber, clipIndex, // included for UI highlighting
  segments: [{ clipNumber, clipIndex, startSec, endSec, formattedStart, formattedEnd, durationSec }]
}
```

## 7) Auto-Match configuration

Settings are stored in localStorage and mirrored to:
- `~/.config/Auto Clipoda/ai-keys.json`

Keys (do **not** commit secrets):
- `clipoda_whisper_api_key` / `whisperApiKey`
- `clipoda_whisper_base_url` / `whisperBaseUrl` (default `https://api.openai.com/v1`; Groq: `https://api.groq.com/openai/v1`)
- `clipoda_whisper_model` / `whisperModel` (default `whisper-1`; Groq example `whisper-large-v3`)
- `clipoda_twelvelabs_api_key` / `twelveLabsApiKey`

TwelveLabs index cache: `localStorage` key prefix `clipoda_tl_index_<videoName>_<size>`.

## 8) Build / run / package

From `desktop/`:

```bash
npm install
npm run dev      # Vite dev
npm run electron # Electron (expects dev server / dist depending config)
npm run build    # Vite production build
npm run dist:linux   # build + electron-builder AppImage
```

After packaging:
```bash
cp -f "desktop/dist-electron/Auto Clipoda-1.0.0.AppImage" "/home/solitude/Desktop/Auto Clipoda.AppImage"
chmod +x "/home/solitude/Desktop/Auto Clipoda.AppImage"
```

## 9) Known issues / technical debt

- **Secrets hygiene**: API keys must never be committed. They live in user config; verify before pushing.
- **Real API validation needed**: run full Auto-Match on a real script+movie with Groq+TwelveLabs keys; inspect confidence distribution and review UX.
- **TwelveLabs response assumptions**: v1.3 search has no numeric score; derived score heuristic may need tuning. `searchLineClips` adds `transcription` options — confirm account/model support.
- **Large media IPC**: audio chunks sent as base64 through Electron IPC; OK for compressed chunks but could be optimized to temp file paths.
- **Clipper latent UI/data quirks**: older clip grid fields (`clipIndex`/`clipNumber`) were inconsistent; engine now adds them, but legacy projects should be sanity checked.
- **Old README/root docs**: root README still describes old Clipoda/Expo paths/downloads; needs refresh for Auto Clipoda desktop PRD.
- **Expo/mobile parity**: mobile app (`src/clipoda/...`, `App.tsx`, `app.json`) was not updated for PRD auto-match parity except incidental rebrand/assets.
- **Auth/license**: remote license repo returns 404; local fallback password is `nitin`. Review for production.
- **Electron security**: `webSecurity:false` is enabled for local file playback convenience; evaluate risk before wider distribution.
- **Build warning**: `expo/tsconfig.base` warning appears during desktop Vite build (harmless but noisy).

## 10) Suggested next tasks (priority)

1. **Real E2E QA**: test Video Mode + Screenshot Mode on a short clip with script; confirm auto-lock/review/unbound buckets, review modal apply, undo, export.
2. **Tune confidence scoring**: calibrate derived TwelveLabs score and temporal weights using real results.
3. **Better progress/cancellation**: allow cancel during long Whisper/TwelveLabs runs; surface per-line failures clearly.
4. **Export/UX polish**: confirm `boundClip` export handles merged/multi-segment clips exactly as expected.
5. **Docs cleanup**: update root README, remove stale download paths, add Auto-Match setup instructions/screenshots.
6. **Tests**: add unit tests for `whisperService.alignScriptLines`, `autoMatchEngine` threshold/monotonic logic, and `subtitleParser`.
7. **Security hardening**: move keys to OS keychain or encrypted store for production; revisit `webSecurity` and remote auth.
8. **Mobile parity** (optional): port PRD engine/UI decisions to Expo/mobile if needed.

## 11) Quick smoke checks

```bash
# Build desktop
cd desktop && npm run build

# Package Linux
cd desktop && npm run dist:linux

# Check no secrets committed
cd .. && git grep -nE 'tlk_|gsk_|sk-[A-Za-z0-9]' -- . ':!context.md'
```

## 12) Handoff notes for next model

- Do **not** write user API keys into repo files. Use `~/.config/Auto Clipoda/ai-keys.json` or the app Settings modal.
- Be careful: repo has old mobile + desktop code; recent work is mostly under `desktop/`.
- Before big refactors, check `git status` — user may have local artifact noise; currently clean after push.
- If changing Auto-Match behavior, preserve PRD thresholds and monotonic rule unless explicitly requested.