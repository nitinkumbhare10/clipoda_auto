import React, { useState, useEffect } from 'react';
import { Header } from './components/Header';
import { VideoPickerCard } from './components/VideoPickerCard';
import { PasteSubtitlesModal } from './components/PasteSubtitlesModal';
import { ClipodaViewer } from './components/ClipodaViewer';
import { ClipodaVideoClipper } from './components/ClipodaVideoClipper';
import { SubtitleLinesList } from './components/SubtitleLinesList';
import { VideoFrameExtractor } from './services/frameExtractor';
import { SubtitleParser } from './services/subtitleParser';
import { DesktopProjectStorageService } from './services/projectStorage';
import { AutoMatchEngine } from './services/autoMatchEngine';
import { AuthService } from './services/authService';
import { LockScreenModal } from './components/LockScreenModal';
import { AutoMatchChoiceModal } from './components/AutoMatchChoiceModal';
import { AutoMatchSettingsModal } from './components/AutoMatchSettingsModal';
import { SemanticReviewModal } from './components/SemanticReviewModal';
import {
  FolderOpen,
  Play,
  Trash2,
  CheckCircle2,
  Bookmark,
  Film,
  Sparkles,
  Scissors,
  Loader2,
  Undo2,
  X,
} from 'lucide-react';

export default function App() {
  const theme = 'dark';

  // App mode: 'screenshots' | 'video_clips' (Default: video_clips)
  const [appMode, setAppMode] = useState('video_clips');

  // Video state
  const [videoFile, setVideoFile] = useState(null);
  const [videoName, setVideoName] = useState('');

  // Subtitle state
  const [subtitleContent, setSubtitleContent] = useState('');
  const [subtitleFileName, setSubtitleFileName] = useState('');
  const [pasteModalOpen, setPasteModalOpen] = useState(false);

  // Stepper fps (1 to 5, default 2)
  const [fps, setFps] = useState(2);
  const [segmentDuration, setSegmentDuration] = useState(5); // Equal chunk slice duration in seconds (default 5s)

  // Processing state
  const [isProcessing, setIsProcessing] = useState(false);
  const [processProgress, setProcessProgress] = useState(null);

  // Video clips export state
  const [isExportingClips, setIsExportingClips] = useState(false);
  const [exportClipsProgress, setExportClipsProgress] = useState(null);
  const [exportSuccessData, setExportSuccessData] = useState(null);

  // Movie Video Clipper Preparation state
  const [isPreparingClipper, setIsPreparingClipper] = useState(false);
  const [clipperPrepProgress, setClipperPrepProgress] = useState(null);

  // Project state
  const [project, setProject] = useState(null);
  const [activeLineIndex, setActiveLineIndex] = useState(0);
  const [searchQuery, setSearchQuery] = useState('');

  // Undo history (auto-match batches and manual locks are fully reversible)
  const [undoStack, setUndoStack] = useState([]);

  // Semantic Auto-Match state
  const [isMatching, setIsMatching] = useState(false);
  const [matchProgress, setMatchProgress] = useState(null);
  const [choiceModalVisible, setChoiceModalVisible] = useState(false);
  const [settingsModalVisible, setSettingsModalVisible] = useState(false);
  const [reviewModalVisible, setReviewModalVisible] = useState(false);
  const [semanticSuggestions, setSemanticSuggestions] = useState([]);
  const [autoMatchSummary, setAutoMatchSummary] = useState(null);

  // Saved projects list
  const [savedProjects, setSavedProjects] = useState([]);

  // Remote Authentication state
  const [isAuthenticated, setIsAuthenticated] = useState(false);
  const [isCheckingAuth, setIsCheckingAuth] = useState(true);
  const [authErrorMessage, setAuthErrorMessage] = useState('');

  // Apply permanent dark theme attribute to body & listen for trim progress
  useEffect(() => {
    document.body.setAttribute('data-theme', 'dark');

    // Verify remote password session on startup, window focus, and every 45s
    const checkAuth = () => {
      AuthService.verifyExistingSession().then((res) => {
        if (res && res.authenticated) {
          setIsAuthenticated(true);
        } else {
          setAuthErrorMessage(res?.error || '');
          setIsAuthenticated(false);
        }
        setIsCheckingAuth(false);
      });
    };

    checkAuth();
    window.addEventListener('focus', checkAuth);
    const authInterval = setInterval(checkAuth, 45000);

    refreshSavedProjects();

    const unsubscribe = window.electronAPI?.onTrimProgress
      ? window.electronAPI.onTrimProgress((data) => setExportClipsProgress(data))
      : null;

    return () => {
      window.removeEventListener('focus', checkAuth);
      clearInterval(authInterval);
      if (typeof unsubscribe === 'function') unsubscribe();
    };
  }, []);

  const refreshSavedProjects = async () => {
    try {
      const list = await DesktopProjectStorageService.getSavedProjects();
      setSavedProjects(list);
    } catch (err) {
      console.warn('Failed to load saved projects:', err);
    }
  };

  const persistProject = (updatedProject) => {
    DesktopProjectStorageService.saveProject(updatedProject)
      .then(() => refreshSavedProjects())
      .catch((err) => console.warn('Auto-save error:', err));
  };

  /** Single write path for project changes: snapshot for Undo + auto-save. */
  const commitProjectUpdate = (updater, recordUndo = true) => {
    if (!project) return null;
    if (recordUndo) {
      setUndoStack((prev) => [...prev.slice(-9), project]);
    }
    const updated = typeof updater === 'function' ? updater(project) : updater;
    setProject(updated);
    persistProject(updated);
    return updated;
  };

  const handleUndo = () => {
    if (!undoStack.length) return;
    const previous = undoStack[undoStack.length - 1];
    setUndoStack((prev) => prev.slice(0, -1));
    setProject(previous);
    persistProject(previous);
    setAutoMatchSummary({ message: 'Last change undone.', tone: 'info' });
  };

  const handleSelectVideo = async (fileOrObj) => {
    setVideoFile(fileOrObj);
    setVideoName(fileOrObj.name || 'video.mp4');
    setProject(null);

    const filePath = fileOrObj.path || fileOrObj.filePath;
    if (filePath && window.electronAPI?.ensurePlayableMp4 && !filePath.toLowerCase().endsWith('.mp4')) {
      // Background optimization so container is immediately ready
      window.electronAPI.ensurePlayableMp4(filePath).then((res) => {
        if (res && res.success && res.path) {
          setVideoFile((prev) => {
            if (!prev) return prev;
            return {
              ...prev,
              path: res.path,
              filePath: res.path,
              fileUrl: res.fileUrl,
              originalPath: res.originalPath || filePath,
              isRemuxed: !!res.remuxed,
              needsClipPreview: !!res.needsClipPreview,
              isHevcOr10Bit: !!res.isHevcOr10Bit,
            };
          });
        }
      }).catch((e) => console.warn('Background remux error:', e));
    }

    // If no subtitles were explicitly loaded yet, attempt auto-extracting embedded text subtitles
    if (filePath && window.electronAPI?.extractSubtitles && !subtitleContent) {
      try {
        const subRes = await window.electronAPI.extractSubtitles(filePath);
        if (subRes && subRes.success && subRes.content && subRes.content.trim()) {
          setSubtitleContent(subRes.content);
          setSubtitleFileName((fileOrObj.name || 'movie') + ' (Embedded Subtitles)');
        }
      } catch (subErr) {
        console.warn('Auto subtitle probe note:', subErr);
      }
    }
  };

  const handleSelectSubtitleFile = (fileName, content) => {
    if (!content.trim()) {
      alert('The selected subtitle file is empty.');
      return;
    }
    setSubtitleContent(content);
    setSubtitleFileName(fileName);
    setProject(null);
  };

  const handleStartExtract = async () => {
    if (!videoFile) {
      alert('Please select a video file.');
      return;
    }
    if (!subtitleContent.trim()) {
      alert('Please select or paste subtitles.');
      return;
    }

    setIsProcessing(true);
    setProcessProgress({ percent: 0, currentLine: 0, totalLines: 0 });

    try {
      let activeVideoFile = videoFile;
      const rawPath = videoFile.originalPath || videoFile.path || videoFile.filePath;
      if (window.electronAPI?.ensurePlayableMp4 && rawPath && !rawPath.toLowerCase().endsWith('.mp4')) {
        const res = await window.electronAPI.ensurePlayableMp4(rawPath);
        if (res && res.success && res.path) {
          activeVideoFile = {
            ...videoFile,
            path: res.path,
            filePath: res.path,
            fileUrl: res.fileUrl,
            originalPath: res.originalPath || rawPath,
            isRemuxed: !!res.remuxed,
          };
          setVideoFile(activeVideoFile);
        }
      }

      const newProj = await VideoFrameExtractor.processVideoWithSubtitles(
        activeVideoFile,
        subtitleContent,
        fps,
        (progress) => {
          setProcessProgress(progress);
        }
      );
      newProj.type = 'screenshots';
      newProj.videoFile = activeVideoFile;
      newProj.subtitleFileName = subtitleFileName;
      setProject(newProj);
      setActiveLineIndex(0);

      // Auto-persist new project
      DesktopProjectStorageService.saveProject(newProj)
        .then(() => refreshSavedProjects())
        .catch((err) => console.warn('Failed to auto-save project:', err));
    } catch (err) {
      alert(`Notice: ${err.message || 'Failed to extract video screenshots.'}`);
    } finally {
      setIsProcessing(false);
      setProcessProgress(null);
    }
  };

  // Start Movie Video Clipper Mode (Direct Movie Trimming with Probing & Progress UI)
  const handleStartVideoClipper = async (customDuration) => {
    if (!videoFile) {
      alert('Please select a movie or video file.');
      return;
    }

    const chosenDuration = customDuration || segmentDuration || 5;
    setIsPreparingClipper(true);

    const rawPath = videoFile.originalPath || videoFile.path || videoFile.filePath;
    const isNotMp4 = rawPath && !rawPath.toLowerCase().endsWith('.mp4');

    setClipperPrepProgress({
      percent: 15,
      step: 1,
      totalSteps: 4,
      title: isNotMp4
        ? 'Optimizing video container for instant seeking & playback...'
        : 'Probing movie duration & audio streams...',
      detail: videoName,
    });

    try {
      // Small pause to allow React to paint the progress bar modal
      await new Promise((r) => setTimeout(r, 60));

      let activeVideoFile = videoFile;
      if (window.electronAPI?.ensurePlayableMp4 && rawPath && isNotMp4) {
        try {
          const playableRes = await window.electronAPI.ensurePlayableMp4(rawPath);
          if (playableRes && playableRes.success && playableRes.path) {
            activeVideoFile = {
              ...videoFile,
              path: playableRes.path,
              filePath: playableRes.path,
              fileUrl: playableRes.fileUrl,
              originalPath: playableRes.originalPath || rawPath,
              isRemuxed: !!playableRes.remuxed,
              needsClipPreview: !!playableRes.needsClipPreview,
              isHevcOr10Bit: !!playableRes.isHevcOr10Bit,
            };
            setVideoFile(activeVideoFile);
          }
        } catch (prepErr) {
          console.warn('Playback container optimization note:', prepErr);
        }
      }

      const filePath = activeVideoFile.path || activeVideoFile.filePath || rawPath;
      let probed = null;
      if (window.electronAPI?.probeVideo && filePath) {
        probed = await window.electronAPI.probeVideo(filePath);
      }

      // If duration is missing from active file, fallback probe rawPath
      if ((!probed || !probed.duration || probed.duration <= 0) && rawPath && rawPath !== filePath && window.electronAPI?.probeVideo) {
        const rawProbed = await window.electronAPI.probeVideo(rawPath);
        if (rawProbed && rawProbed.duration > 0) {
          probed = rawProbed;
        }
      }

      if (!probed || !probed.duration || probed.duration <= 0) {
        // Fallback: Measure duration directly via browser HTML5 video element (works seamlessly on Web & Netlify)
        try {
          const tempVideo = document.createElement('video');
          tempVideo.preload = 'metadata';
          const videoSrc = activeVideoFile.fileUrl ||
            (activeVideoFile instanceof File || activeVideoFile instanceof Blob ? URL.createObjectURL(activeVideoFile) : '');
          if (videoSrc) {
            tempVideo.src = videoSrc;
            await new Promise((resolve) => {
              tempVideo.onloadedmetadata = () => resolve();
              tempVideo.onerror = () => resolve();
              setTimeout(resolve, 3500);
            });
            if (tempVideo.duration && tempVideo.duration > 0) {
              probed = {
                duration: tempVideo.duration,
                width: tempVideo.videoWidth || 1280,
                height: tempVideo.videoHeight || 720,
              };
            }
          }
        } catch (e) {
          console.warn('Browser video duration fallback note:', e);
        }
      }

      if (!probed || !probed.duration || probed.duration <= 0) {
        alert(
          `Cannot open video: The file "${videoName}" has an invalid duration (0s) or is incomplete/corrupted. Please choose a valid video file.`
        );
        setIsPreparingClipper(false);
        setClipperPrepProgress(null);
        return;
      }

      const durText = `${Math.floor(probed.duration / 60)} min ${Math.floor(probed.duration % 60)}s`;

      let activeSubtitle = subtitleContent;
      // Auto-extract embedded subtitles if not yet provided
      if ((!activeSubtitle || !activeSubtitle.trim()) && window.electronAPI?.extractSubtitles && filePath) {
        setClipperPrepProgress({
          percent: 35,
          step: 2,
          totalSteps: 4,
          title: 'Extracting movie subtitles & dialogues...',
          detail: 'Scanning video streams for dialogue lines...',
        });
        try {
          const subRes = await window.electronAPI.extractSubtitles(filePath);
          if (subRes && subRes.success && subRes.content && subRes.content.trim()) {
            activeSubtitle = subRes.content;
            setSubtitleContent(subRes.content);
            setSubtitleFileName((videoFile.name || 'movie') + ' (Embedded Subtitles)');
          }
        } catch (subErr) {
          console.warn('Clipper subtitle extraction note:', subErr);
        }
      }

      setClipperPrepProgress({
        percent: 60,
        step: 2,
        totalSteps: 4,
        title: 'Parsing script & dialogue lines...',
        detail: durText,
      });
      await new Promise((r) => setTimeout(r, 60));

      let parsedLines = [];
      if (activeSubtitle && activeSubtitle.trim()) {
        const rawLines = SubtitleParser.parse(activeSubtitle);
        if (rawLines && rawLines.length > 0) {
          parsedLines = rawLines.map((raw, idx) => ({
            id: `line_${idx}`,
            index: idx,
            startTimeMs: raw.startMs ?? (raw.startTimeMs || 0),
            endTimeMs: raw.endMs ?? (raw.endTimeMs || (raw.startMs || 0) + 2500),
            formattedStart: SubtitleParser.formatMs(raw.startMs ?? (raw.startTimeMs || 0)),
            formattedEnd: SubtitleParser.formatMs(raw.endMs ?? (raw.endTimeMs || (raw.startMs || 0) + 2500)),
            text: (raw.text && raw.text.trim()) ? raw.text.trim() : `Line ${idx + 1} Dialogue`,
            boundClip: null,
          }));
        }
      }

      // If no valid subtitle lines were provided or parsed, auto-generate numbered line slots
      if (parsedLines.length === 0) {
        const totalSec = probed?.duration || 1800;
        const estimatedCount = Math.min(250, Math.ceil(totalSec / chosenDuration));
        for (let i = 0; i < estimatedCount; i++) {
          const startMs = i * chosenDuration * 1000;
          const endMs = (i + 1) * chosenDuration * 1000;
          parsedLines.push({
            id: `line_${i}`,
            index: i,
            startTimeMs: startMs,
            endTimeMs: endMs,
            formattedStart: SubtitleParser.formatMs(startMs),
            formattedEnd: SubtitleParser.formatMs(endMs),
            text: `Line ${i + 1} Dialogue`,
            boundClip: null,
          });
        }
      }

      setClipperPrepProgress({
        percent: 80,
        step: 3,
        totalSteps: 4,
        title: 'Calculating equal movie clip segments...',
        detail: `${parsedLines.length} lines ready`,
      });
      await new Promise((r) => setTimeout(r, 60));

      const newProj = {
        id: `clipper_${Date.now()}`,
        type: 'video_clips',
        videoName,
        videoFile: activeVideoFile,
        videoDuration: probed?.duration || 0,
        subtitleFileName: subtitleFileName || (subtitleContent ? 'Script' : 'Auto Generated Lines'),
        lines: parsedLines,
        allFrames: [],
        segmentDuration: chosenDuration,
        createdAt: Date.now(),
      };

      setClipperPrepProgress({
        percent: 100,
        step: 4,
        totalSteps: 4,
        title: 'Opening Movie Video Clipper...',
        detail: 'Ready!',
      });
      await new Promise((r) => setTimeout(r, 120));

      setProject(newProj);
      setActiveLineIndex(0);

      DesktopProjectStorageService.saveProject(newProj)
        .then(() => refreshSavedProjects())
        .catch((err) => console.warn('Failed to auto-save clipper project:', err));
    } catch (err) {
      alert(`Notice: ${err.message || 'Failed to prepare video clipper.'}`);
    } finally {
      setIsPreparingClipper(false);
      setClipperPrepProgress(null);
    }
  };

  const handleBindClipToLine = (lineIndex, boundClip) => {
    if (!project) return;
    commitProjectUpdate((prev) => {
      const updatedLines = [...prev.lines];
      if (updatedLines[lineIndex]) {
        updatedLines[lineIndex] = { ...updatedLines[lineIndex], boundClip };
      }
      return { ...prev, lines: updatedLines };
    });
  };



  const handleExportVideoClips = async (exportOptions = {}) => {
    if (!project) return;
    const lockedLines = project.lines.filter((l) => !!l.boundClip);
    if (lockedLines.length === 0) {
      alert('Please lock at least one video clip to a line first.');
      return;
    }

    if (!window.electronAPI?.selectFolderDialog) {
      alert('Video export requires the Auto Clipoda desktop app with FFmpeg.');
      return;
    }

    const outputDir = await window.electronAPI.selectFolderDialog();
    if (!outputDir) return;

    setIsExportingClips(true);
    setExportClipsProgress({
      percent: 0,
      current: 0,
      total: lockedLines.length,
      status: `Initializing FFmpeg export for ${lockedLines.length} clips...`,
      fileName: '1.mp4',
    });

    try {
      const videoPath =
        project.videoFile?.filePath ||
        project.videoFile?.path ||
        videoFile?.filePath ||
        videoFile?.path;

      if (!videoPath) {
        throw new Error(
          'Video file path is not accessible. Please re-select the video file from disk.'
        );
      }

      // Strictly map line index + 1 so Line 1 becomes 1.mp4, Line 2 becomes 2.mp4, etc.
      const clipsData = lockedLines.map((l) => ({
        index: l.index,
        lineNumber: l.index + 1,
        startSec: l.boundClip.startSec,
        endSec: l.boundClip.endSec,
        formattedStart: l.boundClip.formattedStart,
        formattedEnd: l.boundClip.formattedEnd,
        lineText: l.text,
        segments: l.boundClip.segments || null,
      }));

      const res = await window.electronAPI.batchTrimClips({
        videoPath,
        outputDir,
        clips: clipsData,
        muteAudio: Boolean(exportOptions?.muteAudio),
        flipHorizontal: Boolean(exportOptions?.flipHorizontal),
      });

      if (res && res.success) {
        setExportSuccessData({ count: res.count, outputDir: res.outputDir });
      } else {
        throw new Error(res?.error || 'Failed to export video clips.');
      }
    } catch (err) {
      alert(`Export Error: ${err.message}`);
    } finally {
      setIsExportingClips(false);
      setExportClipsProgress(null);
    }
  };

  const handleResetProject = () => {
    if (confirm('Back to Home screen?')) {
      setProject(null);
      setVideoFile(null);
      setVideoName('');
      setSubtitleContent('');
      setSubtitleFileName('');
      setSearchQuery('');
      refreshSavedProjects();
    }
  };

  const handleBindFrameToLine = (lineIndex, frame) => {
    if (!project) return;
    commitProjectUpdate((prev) => {
      const updatedLines = [...prev.lines];
      if (updatedLines[lineIndex]) {
        updatedLines[lineIndex] = { ...updatedLines[lineIndex], boundFrame: frame };
      }
      return { ...prev, lines: updatedLines };
    });
  };

  // ------------------------------------------------------------------ Auto-Match
  const handleStartAutoMatch = () => {
    if (!project || !project.lines?.length) {
      alert('Please load a video and script first.');
      return;
    }
    setChoiceModalVisible(true);
  };

  const handleRunAutoMatch = async (engineChoice) => {
    if (!project) return;
    setChoiceModalVisible(false);
    setAutoMatchSummary(null);
    setIsMatching(true);
    setMatchProgress({ stage: 'starting', percent: 2, message: 'Starting Auto-Match...' });

    try {
      const result = await AutoMatchEngine.runAutoMatch({
        project,
        videoFile,
        engine: engineChoice,
        onProgress: (progress) => setMatchProgress(progress),
      });

      // PRD step 4: >=85% locks immediately. 65-84% goes to the review modal,
      // <65% is left unbound for manual editing.
      const updatedLines = result.alignedLines.map((line) => ({ ...line }));
      result.suggestions.forEach((suggestion) => {
        if (!suggestion.accepted || suggestion.confidenceLevel !== 'high') return;
        const target = updatedLines[suggestion.lineIndex];
        if (!target) return;
        if (suggestion.suggestedClip) target.boundClip = suggestion.suggestedClip;
        if (suggestion.suggestedFrame) target.boundFrame = suggestion.suggestedFrame;
      });

      const timingChanged = result.alignedLines.some((line, idx) => {
        const original = project.lines[idx];
        return original && (original.startTimeMs !== line.startTimeMs || original.endTimeMs !== line.endTimeMs);
      });
      if (timingChanged || result.suggestions.length > 0) {
        commitProjectUpdate((prev) => ({ ...prev, lines: updatedLines }));
      }

      const reviewItems = result.suggestions
        .filter((suggestion) => suggestion.confidenceLevel === 'medium')
        .map((suggestion) => ({ ...suggestion, accepted: false }));
      setSemanticSuggestions(reviewItems);
      if (reviewItems.length > 0) setReviewModalVisible(true);

      const parts = [
        `${result.stats.locked} auto-locked (≥85%)`,
        `${result.stats.review} for review (65–84%)`,
        `${result.stats.unbound} left unbound (<65%)`,
      ];
      if (result.skippedCount) parts.push(`${result.skippedCount} already-locked lines skipped`);
      if (result.warnings.length) parts.push(result.warnings[0]);
      setAutoMatchSummary({ message: parts.join(' • '), tone: 'success' });
    } catch (err) {
      console.error('AutoMatch error:', err);
      alert(`Auto-Match failed: ${err.message || 'Unknown error'}`);
    } finally {
      setIsMatching(false);
      setMatchProgress(null);
    }
  };

  const handleApplySemanticMatches = (accepted) => {
    if (!project || !accepted.length) return;
    commitProjectUpdate((prev) => {
      const updatedLines = [...prev.lines];
      accepted.forEach((item) => {
        const target = updatedLines[item.lineIndex];
        if (!target) return;
        if (item.suggestedClip) target.boundClip = item.suggestedClip;
        if (item.suggestedFrame) target.boundFrame = item.suggestedFrame;
      });
      return { ...prev, lines: updatedLines };
    });
    setAutoMatchSummary({
      message: `✓ ${accepted.length} reviewed match${accepted.length > 1 ? 'es' : ''} locked and saved. Undo is available.`,
      tone: 'success',
    });
  };

  useEffect(() => {
    const handleUndoShortcut = (event) => {
      const tag = event.target?.tagName;
      if (['INPUT', 'TEXTAREA', 'SELECT'].includes(tag)) return;
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'z') {
        event.preventDefault();
        handleUndo();
      }
    };
    window.addEventListener('keydown', handleUndoShortcut);
    return () => window.removeEventListener('keydown', handleUndoShortcut);
  }, [undoStack, project]);

  const handleSaveCurrentProject = async () => {
    if (!project) return;
    try {
      await DesktopProjectStorageService.saveProject(project);
      await refreshSavedProjects();
      alert('Project Saved! All screenshots and locked lines are saved locally.');
    } catch (err) {
      alert(`Failed to save project: ${err.message}`);
    }
  };

  const handleOpenSavedProject = async (id) => {
    try {
      const loaded = await DesktopProjectStorageService.loadProject(id);
      if (loaded) {
        if (Array.isArray(loaded.lines)) {
          loaded.lines = loaded.lines.map((l, idx) => ({
            ...l,
            index: typeof l.index === 'number' && !isNaN(l.index) ? l.index : idx,
            id: l.id || `line_${idx}`,
            formattedStart: l.formattedStart || SubtitleParser.formatMs(l.startTimeMs || 0),
            formattedEnd: l.formattedEnd || SubtitleParser.formatMs(l.endTimeMs || 0),
          }));
        }

        // If project video is non-MP4 (e.g. MKV), ensure fast MP4 preview cache is used
        const rawVideoPath = loaded.videoFile?.originalPath || loaded.videoFile?.filePath || loaded.videoFile?.path;
        if (window.electronAPI?.ensurePlayableMp4 && rawVideoPath && !rawVideoPath.toLowerCase().endsWith('.mp4')) {
          window.electronAPI.ensurePlayableMp4(rawVideoPath).then((playableRes) => {
            if (playableRes?.success && playableRes.path) {
              setProject((prev) => {
                if (!prev || prev.id !== loaded.id) return prev;
                return {
                  ...prev,
                  videoFile: {
                    ...prev.videoFile,
                    path: playableRes.path,
                    filePath: playableRes.path,
                    fileUrl: playableRes.fileUrl,
                    originalPath: playableRes.originalPath || rawVideoPath,
                    isRemuxed: !!playableRes.remuxed,
                  },
                };
              });
            }
          }).catch((err) => console.warn('Open project ensurePlayableMp4:', err));
        }

        setProject(loaded);
        setActiveLineIndex(0);
      } else {
        alert('Could not open saved project.');
      }
    } catch (err) {
      alert(`Error opening project: ${err.message}`);
    }
  };

  const handleDeleteSavedProject = async (id, name, e) => {
    e?.stopPropagation();
    if (confirm(`Are you sure you want to delete "${name}"? This will permanently delete its saved screenshots.`)) {
      try {
        await DesktopProjectStorageService.deleteProject(id);
        await refreshSavedProjects();
      } catch (err) {
        alert(`Failed to delete project: ${err.message}`);
      }
    }
  };

  if (isCheckingAuth) {
    return (
      <div
        style={{
          minHeight: '100vh',
          background: '#030712',
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
          justifyContent: 'center',
          color: '#38bdf8',
          gap: '16px',
        }}
      >
        <div
          style={{
            width: '64px',
            height: '64px',
            borderRadius: '18px',
            background: 'rgba(56, 189, 248, 0.1)',
            border: '1.5px solid rgba(56, 189, 248, 0.4)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            boxShadow: '0 0 25px rgba(56, 189, 248, 0.25)',
          }}
        >
          <Scissors size={32} color="#38bdf8" style={{ transform: 'rotate(-45deg)' }} />
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: '8px', fontSize: '13px', color: '#94a3b8' }}>
          <Loader2 size={16} className="animate-spin" />
          <span>Verifying security license...</span>
        </div>
      </div>
    );
  }

  if (!isAuthenticated) {
    return (
      <LockScreenModal
        onAuthenticated={() => {
          setIsAuthenticated(true);
          setAuthErrorMessage('');
        }}
        initialError={authErrorMessage}
      />
    );
  }

  return (
    <div className="app-container">
      {!project && <Header />}

      <main className={`app-content ${project ? 'app-content-wide' : ''}`}>
        {/* Setup & Configuration Card (When project is not loaded) */}
        {!project && (
          <>
            <VideoPickerCard
              appMode={appMode}
              onChangeAppMode={setAppMode}
              videoFile={videoFile}
              videoName={videoName}
              onSelectVideo={handleSelectVideo}
              subtitleContent={subtitleContent}
              subtitleFileName={subtitleFileName}
              onSelectSubtitleFile={handleSelectSubtitleFile}
              onOpenPasteModal={() => setPasteModalOpen(true)}
              fps={fps}
              onChangeFps={setFps}
              segmentDuration={segmentDuration}
              onChangeSegmentDuration={setSegmentDuration}
              isProcessing={isProcessing}
              processProgress={processProgress}
              onStartExtract={handleStartExtract}
              onStartVideoClipper={handleStartVideoClipper}
            />

            {/* Saved Projects Section */}
            {savedProjects.length > 0 && (
              <section className="saved-projects-section">
                <div className="saved-projects-header">
                  <div className="saved-projects-title-row">
                    <FolderOpen size={18} className="cyan-text" />
                    <span>Saved Projects</span>
                  </div>
                  <span className="saved-projects-count">{savedProjects.length}</span>
                </div>

                <div className="saved-projects-list">
                  {savedProjects.map((item) => {
                    const isDone = item.totalLines > 0 && item.boundCount === item.totalLines;
                    const isClipper = item.type === 'video_clips';
                    const dateStr = new Date(item.savedAt).toLocaleDateString(undefined, {
                      month: 'short',
                      day: 'numeric',
                      hour: '2-digit',
                      minute: '2-digit',
                    });

                    return (
                      <div key={item.id} className="saved-project-card">
                        <div
                          className="saved-project-thumb"
                          onClick={() => handleOpenSavedProject(item.id)}
                          style={{
                            cursor: 'pointer',
                            background: isClipper ? 'rgba(168, 85, 247, 0.15)' : undefined,
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'center',
                          }}
                        >
                          {item.previewUri ? (
                            <img src={item.previewUri} alt={item.videoName} />
                          ) : isClipper ? (
                            <Scissors size={22} color="#c084fc" />
                          ) : (
                            <Film size={22} color="#71717a" />
                          )}
                        </div>

                        <div className="saved-project-info" onClick={() => handleOpenSavedProject(item.id)}>
                          <div className="saved-project-name" title={item.videoName}>
                            {item.videoName}
                          </div>
                          <div className="saved-project-meta">
                            <span
                              className={`saved-project-pill ${
                                isDone ? 'pill-done' : 'pill-pending'
                              }`}
                              style={
                                isClipper && !isDone
                                ? {
                                    background: 'rgba(168, 85, 247, 0.15)',
                                    color: '#c084fc',
                                    borderColor: 'rgba(168, 85, 247, 0.3)',
                                  }
                                : undefined
                              }
                            >
                              {isDone ? <CheckCircle2 size={11} /> : isClipper ? <Scissors size={11} /> : <Bookmark size={11} />}
                              {item.boundCount}/{item.totalLines} {isClipper ? 'Clips' : 'Shots'}
                            </span>
                            <span className="saved-project-date">{dateStr}</span>
                          </div>
                        </div>

                        <div className="saved-project-actions">
                          <button
                            type="button"
                            className="btn-open-project"
                            title="Open Project"
                            onClick={() => handleOpenSavedProject(item.id)}
                          >
                            <Play size={14} />
                          </button>
                          <button
                            type="button"
                            className="btn-delete-project"
                            title="Delete Project"
                            onClick={(e) => handleDeleteSavedProject(item.id, item.videoName, e)}
                          >
                            <Trash2 size={14} />
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </section>
            )}
          </>
        )}

        {/* Project Review Viewer (When project is loaded) */}
        {project && project.type === 'video_clips' ? (
          <ClipodaVideoClipper
            project={project}
            lines={project.lines}
            activeLineIndex={activeLineIndex}
            segmentDuration={project.segmentDuration || segmentDuration || 5}
            onChangeSegmentDuration={(newDur) => {
              const updated = { ...project, segmentDuration: newDur };
              setProject(updated);
              DesktopProjectStorageService.saveProject(updated).catch(() => {});
            }}
            onSelectLine={setActiveLineIndex}
            onUpdateLines={(newLines) => {
              const updated = { ...project, lines: newLines };
              setProject(updated);
              setActiveLineIndex(0);
              DesktopProjectStorageService.saveProject(updated).catch(() => {});
            }}
            onBindClipToLine={handleBindClipToLine}
            onResetProject={handleResetProject}
            onSaveProject={handleSaveCurrentProject}
            onExportVideoClips={handleExportVideoClips}
            isExporting={isExportingClips}
            exportProgress={exportClipsProgress}
            onStartAutoMatch={handleStartAutoMatch}
            isMatching={isMatching}
            matchProgress={matchProgress}
            onUndo={handleUndo}
            canUndo={undoStack.length > 0}
          />
        ) : project ? (
          <>
            <ClipodaViewer
              lines={project.lines}
              allFrames={project.allFrames}
              activeLineIndex={activeLineIndex}
              onSelectLine={setActiveLineIndex}
              onBindFrameToLine={handleBindFrameToLine}
              videoName={project.videoName}
              aspectRatio={project.aspectRatio}
              onResetProject={handleResetProject}
              onSaveProject={handleSaveCurrentProject}
              onStartAutoMatch={handleStartAutoMatch}
              isMatching={isMatching}
              matchProgress={matchProgress}
              onUndo={handleUndo}
              canUndo={undoStack.length > 0}
            />

            <SubtitleLinesList
              lines={project.lines}
              activeLineIndex={activeLineIndex}
              onSelectLine={setActiveLineIndex}
              searchQuery={searchQuery}
              onChangeSearch={setSearchQuery}
              projectType="screenshots"
            />
          </>
        ) : null}
      </main>

      {/* Video Clips Export Loading Modal with Real-Time Progress Bar */}
      {isExportingClips && (
        <div
          style={{
            position: 'fixed',
            inset: 0,
            background: 'rgba(5, 8, 16, 0.85)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            zIndex: 9999,
          }}
        >
          <div
            style={{
              width: '100%',
              maxWidth: '480px',
              margin: '0 20px',
              textAlign: 'center',
              padding: '32px 28px',
              background: '#0d1117',
              border: '1.5px solid rgba(0, 229, 255, 0.5)',
              borderRadius: '16px',
              boxShadow: '0 24px 60px rgba(0, 0, 0, 0.95), 0 0 25px rgba(0, 229, 255, 0.2)',
            }}
          >
            <Loader2
              size={40}
              color="#00e5ff"
              className="spin"
              style={{ margin: '0 auto 16px auto', display: 'block' }}
            />
            <h3 style={{ fontSize: '18px', fontWeight: '800', color: '#f0f6fc', margin: '0 0 10px 0' }}>
              Processing Video Clips ({exportClipsProgress?.percent != null ? `${exportClipsProgress.percent}%` : '0%'})
            </h3>

            {/* Real-time Progress Bar */}
            <div
              style={{
                width: '100%',
                height: '12px',
                background: '#161b22',
                borderRadius: '6px',
                overflow: 'hidden',
                margin: '18px 0 14px 0',
                border: '1px solid #30363d',
              }}
            >
              <div
                style={{
                  height: '100%',
                  width: `${exportClipsProgress?.percent || 0}%`,
                  background: 'linear-gradient(90deg, #a855f7, #00e5ff)',
                  borderRadius: '6px',
                  transition: 'width 0.25s ease-out',
                  boxShadow: '0 0 14px rgba(0, 229, 255, 0.8)',
                }}
              />
            </div>

            <div
              style={{
                display: 'flex',
                justifyContent: 'space-between',
                fontSize: '13px',
                color: '#8b949e',
                marginBottom: '10px',
                fontWeight: '600',
              }}
            >
              <span>
                {exportClipsProgress?.current != null && exportClipsProgress?.total != null
                  ? `Clip ${exportClipsProgress.current} of ${exportClipsProgress.total}`
                  : 'Preparing FFmpeg...'}
              </span>
              <span style={{ color: '#00e5ff', fontWeight: '700' }}>
                {exportClipsProgress?.fileName ? `File: ${exportClipsProgress.fileName}` : ''}
              </span>
            </div>

            <p style={{ fontSize: '13px', color: '#c9d1d9', margin: 0, fontWeight: '500' }}>
              {exportClipsProgress?.status ||
                (typeof exportClipsProgress === 'string'
                  ? exportClipsProgress
                  : 'Cutting movie clips sequentially into 1.mp4, 2.mp4...')}
            </p>
          </div>
        </div>
      )}

      {/* Export Success Modal */}
      {exportSuccessData && (
        <div
          style={{
            position: 'fixed',
            inset: 0,
            background: 'rgba(3, 7, 18, 0.85)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            zIndex: 9999,
          }}
        >
          <div
            style={{
              width: '100%',
              maxWidth: '460px',
              margin: '0 20px',
              textAlign: 'center',
              padding: '28px',
              background: '#0d1117',
              border: '1.5px solid #10b981',
              borderRadius: '16px',
              boxShadow: '0 20px 60px rgba(0, 0, 0, 0.95), 0 0 25px rgba(16, 185, 129, 0.2)',
            }}
          >
            <CheckCircle2 size={44} color="#10b981" style={{ margin: '0 auto 12px auto' }} />
            <h3 style={{ fontSize: '18px', fontWeight: '800', color: '#f0f6fc', margin: '0 0 8px 0' }}>
              Export Completed!
            </h3>
            <p style={{ fontSize: '13.5px', color: '#94a3b8', margin: '0 0 16px 0', lineHeight: '1.5' }}>
              Successfully exported <strong>{exportSuccessData.count} clips</strong> into:
              <br />
              <span style={{ color: '#00e5ff', fontFamily: 'monospace', fontSize: '12px' }}>
                {exportSuccessData.outputDir}
              </span>
            </p>
            <div style={{ display: 'flex', gap: '10px', justifyContent: 'center' }}>
              {window.electronAPI?.openFolder && (
                <button
                  type="button"
                  onClick={() => window.electronAPI.openFolder(exportSuccessData.outputDir)}
                  style={{
                    padding: '8px 18px',
                    borderRadius: '8px',
                    background: 'linear-gradient(135deg, #10b981, #059669)',
                    color: '#ffffff',
                    border: 'none',
                    fontWeight: '700',
                    fontSize: '13px',
                    cursor: 'pointer',
                  }}
                >
                  Open Output Folder
                </button>
              )}
              <button
                type="button"
                onClick={() => setExportSuccessData(null)}
                style={{
                  padding: '8px 18px',
                  borderRadius: '8px',
                  background: '#21262d',
                  color: '#f0f6fc',
                  border: '1px solid #30363d',
                  fontWeight: '600',
                  fontSize: '13px',
                  cursor: 'pointer',
                }}
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Movie Video Clipper Preparation Progress Modal */}
      {isPreparingClipper && (
        <div
          style={{
            position: 'fixed',
            inset: 0,
            background: 'rgba(5, 8, 16, 0.85)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            zIndex: 9999,
          }}
        >
          <div
            style={{
              width: '100%',
              maxWidth: '460px',
              margin: '0 20px',
              textAlign: 'center',
              padding: '32px 28px',
              background: '#0d1117',
              border: '1.5px solid rgba(168, 85, 247, 0.55)',
              borderRadius: '16px',
              boxShadow: '0 24px 60px rgba(0, 0, 0, 0.95), 0 0 25px rgba(168, 85, 247, 0.25)',
            }}
          >
            <Scissors
              size={42}
              color="#c084fc"
              style={{ margin: '0 auto 16px auto', display: 'block' }}
            />
            <h3 style={{ fontSize: '18px', fontWeight: '800', color: '#f0f6fc', margin: '0 0 10px 0' }}>
              Preparing Movie Video Clipper ({clipperPrepProgress?.percent != null ? `${clipperPrepProgress.percent}%` : '0%'})
            </h3>

            {/* Real-time Progress Bar */}
            <div
              style={{
                width: '100%',
                height: '10px',
                background: '#161b22',
                borderRadius: '8px',
                overflow: 'hidden',
                margin: '16px 0',
                border: '1px solid rgba(255, 255, 255, 0.1)',
              }}
            >
              <div
                style={{
                  height: '100%',
                  width: `${clipperPrepProgress?.percent || 0}%`,
                  background: 'linear-gradient(90deg, #a855f7, #c084fc)',
                  borderRadius: '8px',
                  boxShadow: '0 0 12px rgba(168, 85, 247, 0.8)',
                  transition: 'width 0.2s ease',
                }}
              />
            </div>

            <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '12px', color: '#8b949e' }}>
              <span>{clipperPrepProgress?.title || 'Preparing...'}</span>
              <span style={{ color: '#c084fc', fontWeight: '700' }}>
                {clipperPrepProgress?.detail || ''}
              </span>
            </div>
          </div>
        </div>
      )}



      {/* Paste Subtitles Modal */}
      <PasteSubtitlesModal
        isOpen={pasteModalOpen}
        onClose={() => setPasteModalOpen(false)}
        onSubmit={(text) => {
          setSubtitleContent(text);
          setSubtitleFileName('Custom Pasted Subtitles');
          setProject(null);
        }}
      />

      {/* Auto-Match flow: engine choice → settings → review */}
      <AutoMatchChoiceModal
        isOpen={choiceModalVisible}
        onClose={() => setChoiceModalVisible(false)}
        onSelectTwelveLabs={() => handleRunAutoMatch('ai')}
        onSelectOffline={() => handleRunAutoMatch('offline')}
        onOpenSettings={() => {
          setChoiceModalVisible(false);
          setSettingsModalVisible(true);
        }}
      />

      <AutoMatchSettingsModal
        isOpen={settingsModalVisible}
        onClose={() => setSettingsModalVisible(false)}
        onSaveSuccess={() => setChoiceModalVisible(true)}
      />

      <SemanticReviewModal
        isOpen={reviewModalVisible}
        onClose={() => setReviewModalVisible(false)}
        suggestions={semanticSuggestions}
        onApplyMatches={handleApplySemanticMatches}
        videoFilePath={
          project?.videoFile?.originalPath ||
          project?.videoFile?.filePath ||
          project?.videoFile?.path ||
          videoFile?.filePath ||
          ''
        }
      />

      {isMatching && (
        <div className="fullscreen-modal-overlay" style={{ zIndex: 1300 }}>
          <div
            className="paste-modal-content"
            style={{
              maxWidth: '460px',
              width: '92%',
              background: '#0d1117',
              border: '1px solid rgba(0, 229, 255, 0.45)',
              borderRadius: '14px',
              padding: '26px',
              textAlign: 'center',
            }}
          >
            <Sparkles size={38} color="#00e5ff" className="spin" style={{ marginBottom: 12 }} />
            <h3 style={{ fontSize: 17, fontWeight: 800, color: '#f0f6fc', margin: '0 0 8px' }}>
              Auto-Match in Progress ({matchProgress?.percent || 0}%)
            </h3>
            <div
              style={{
                height: 9,
                background: '#161b22',
                borderRadius: 5,
                overflow: 'hidden',
                border: '1px solid #30363d',
                margin: '14px 0 10px',
              }}
            >
              <div
                style={{
                  height: '100%',
                  width: `${matchProgress?.percent || 0}%`,
                  background: 'linear-gradient(90deg, #00e5ff, #a855f7)',
                  transition: 'width 0.25s ease',
                }}
              />
            </div>
            <p style={{ fontSize: 13, color: '#c9d1d9', margin: 0, lineHeight: 1.5 }}>
              {matchProgress?.message || 'Analyzing script and video scenes...'}
            </p>
            <p style={{ fontSize: 11.5, color: '#64748b', margin: '10px 0 0' }}>
              Cloud transcription and indexing are offloaded so your i3 stays responsive.
            </p>
          </div>
        </div>
      )}

      {autoMatchSummary && !isMatching && (
        <div
          style={{
            position: 'fixed',
            right: 18,
            bottom: 18,
            zIndex: 1400,
            maxWidth: 'min(520px, calc(100vw - 36px))',
            display: 'flex',
            alignItems: 'flex-start',
            gap: 10,
            padding: '12px 14px',
            background: '#0d1117',
            border: `1px solid ${autoMatchSummary.tone === 'success' ? 'rgba(16,185,129,.55)' : 'rgba(56,189,248,.45)'}`,
            borderRadius: 10,
            boxShadow: '0 14px 36px rgba(0,0,0,.65)',
            color: '#c9d1d9',
            fontSize: 12.5,
            lineHeight: 1.5,
          }}
        >
          <CheckCircle2 size={16} color={autoMatchSummary.tone === 'success' ? '#10b981' : '#38bdf8'} />
          <span>{autoMatchSummary.message}</span>
          <button
            type="button"
            onClick={() => setAutoMatchSummary(null)}
            style={{ background: 'transparent', border: 'none', color: '#8b949e', cursor: 'pointer', padding: 0 }}
          >
            <X size={14} />
          </button>
        </div>
      )}
    </div>
  );
}
