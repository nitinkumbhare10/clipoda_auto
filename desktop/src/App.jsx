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
import { SemanticFrameMatcher } from './services/semanticMatcher';
import { TwelveLabsService } from './services/twelveLabsService';
import { SemanticReviewModal } from './components/SemanticReviewModal';
import { TwelveLabsSettingsModal } from './components/TwelveLabsSettingsModal';
import { AutoMatchChoiceModal } from './components/AutoMatchChoiceModal';
import { FolderOpen, Play, Trash2, CheckCircle2, Bookmark, Film, Sparkles, Scissors, Loader2 } from 'lucide-react';

export default function App() {
  const theme = 'dark';

  // App mode: 'screenshots' | 'video_clips'
  const [appMode, setAppMode] = useState('screenshots');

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
  const [previousLinesSnapshot, setPreviousLinesSnapshot] = useState(null);

  // Movie Video Clipper Preparation state
  const [isPreparingClipper, setIsPreparingClipper] = useState(false);
  const [clipperPrepProgress, setClipperPrepProgress] = useState(null);

  // Project state
  const [project, setProject] = useState(null);
  const [activeLineIndex, setActiveLineIndex] = useState(0);
  const [searchQuery, setSearchQuery] = useState('');

  // Semantic Auto-Match state
  const [isMatching, setIsMatching] = useState(false);
  const [matchProgress, setMatchProgress] = useState(null);
  const [semanticSuggestions, setSemanticSuggestions] = useState([]);
  const [reviewModalOpen, setReviewModalOpen] = useState(false);
  const [twelveLabsModalOpen, setTwelveLabsModalOpen] = useState(false);
  const [choiceModalOpen, setChoiceModalOpen] = useState(false);

  // Saved projects list
  const [savedProjects, setSavedProjects] = useState([]);

  // Apply permanent dark theme attribute to body & listen for trim progress
  useEffect(() => {
    document.body.setAttribute('data-theme', 'dark');
    refreshSavedProjects();

    if (window.electronAPI?.onTrimProgress) {
      const unsubscribe = window.electronAPI.onTrimProgress((data) => {
        setExportClipsProgress(data);
      });
      return () => {
        if (typeof unsubscribe === 'function') unsubscribe();
      };
    }
  }, []);

  const refreshSavedProjects = async () => {
    try {
      const list = await DesktopProjectStorageService.getSavedProjects();
      setSavedProjects(list);
    } catch (err) {
      console.warn('Failed to load saved projects:', err);
    }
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
    const updatedLines = [...project.lines];
    if (updatedLines[lineIndex]) {
      updatedLines[lineIndex] = {
        ...updatedLines[lineIndex],
        boundClip,
      };
    }
    const updatedProj = {
      ...project,
      lines: updatedLines,
    };
    setProject(updatedProj);

    DesktopProjectStorageService.saveProject(updatedProj)
      .then(() => refreshSavedProjects())
      .catch((err) => console.warn('Auto-save error:', err));
  };

  const handleAutoTrimAllLines = () => {
    if (!project || !project.lines.length) return;

    // Save snapshot of current lines so user can undo auto-trim
    setPreviousLinesSnapshot(JSON.parse(JSON.stringify(project.lines)));

    const formatSec = (secs) => {
      const m = Math.floor(secs / 60);
      const s = Math.floor(secs % 60);
      const frac = Math.floor((secs % 1) * 10);
      const pad = (n) => n.toString().padStart(2, '0');
      return `${pad(m)}:${pad(s)}.${frac}`;
    };

    const updatedLines = project.lines.map((l) => {
      const startSec = Math.max(0, (l.startTimeMs || 0) / 1000);
      const endSec = Math.max(
        startSec + 0.5,
        (l.endTimeMs || (l.startTimeMs || 0) + 2500) / 1000
      );

      return {
        ...l,
        boundClip: {
          startSec: Number(startSec.toFixed(2)),
          endSec: Number(endSec.toFixed(2)),
          formattedStart: formatSec(startSec),
          formattedEnd: formatSec(endSec),
          durationSec: Number((endSec - startSec).toFixed(2)),
        },
      };
    });

    const updatedProj = {
      ...project,
      lines: updatedLines,
    };
    setProject(updatedProj);

    DesktopProjectStorageService.saveProject(updatedProj)
      .then(() => refreshSavedProjects())
      .catch((err) => console.warn('Auto-save error:', err));
  };

  const handleUndoAutoTrim = () => {
    if (!previousLinesSnapshot || !project) return;
    const restoredProj = {
      ...project,
      lines: previousLinesSnapshot,
    };
    setProject(restoredProj);
    setPreviousLinesSnapshot(null);

    DesktopProjectStorageService.saveProject(restoredProj)
      .then(() => refreshSavedProjects())
      .catch((err) => console.warn('Auto-save error:', err));
  };

  const handleExportVideoClips = async (exportOptions = {}) => {
    if (!project) return;
    const lockedLines = project.lines.filter((l) => !!l.boundClip);
    if (lockedLines.length === 0) {
      alert('Please lock at least one video clip to a line first.');
      return;
    }

    if (!window.electronAPI?.selectFolderDialog) {
      alert('Video export requires the Clipoda desktop app with FFmpeg.');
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
    if (confirm('Load another video and subtitle file?')) {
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
    const updatedLines = [...project.lines];
    if (updatedLines[lineIndex]) {
      updatedLines[lineIndex] = {
        ...updatedLines[lineIndex],
        boundFrame: frame,
      };
    }
    const updatedProj = {
      ...project,
      lines: updatedLines,
    };
    setProject(updatedProj);

    // Auto-save changes locally
    DesktopProjectStorageService.saveProject(updatedProj)
      .then(() => refreshSavedProjects())
      .catch((err) => console.warn('Auto-save error:', err));
  };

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

  // Open Choice Modal for AI Auto-Match
  const handleStartAutoMatch = () => {
    if (!project || !project.lines.length || !project.allFrames.length) {
      alert('Please ensure you have loaded video screenshots and subtitle lines.');
      return;
    }
    setChoiceModalOpen(true);
  };

  // Run Twelve Labs Multimodal AI Matching (Marengo 3.0)
  const handleRunTwelveLabsMatch = async () => {
    setChoiceModalOpen(false);
    if (!TwelveLabsService.hasApiKey()) {
      setTwelveLabsModalOpen(true);
      return;
    }

    let activeVideo = videoFile;
    const isVideoValid = (v) => v && (v.filePath || typeof v.slice === 'function' || v instanceof Blob);

    if (!isVideoValid(activeVideo) && window.electronAPI?.openVideoDialog) {
      activeVideo = await window.electronAPI.openVideoDialog();
      if (activeVideo) {
        setVideoFile(activeVideo);
        setVideoName(activeVideo.name || 'video.mp4');
      }
    }

    if (!isVideoValid(activeVideo)) {
      alert('Original video file is required for Twelve Labs indexing. Please select the video file.');
      return;
    }

    setIsMatching(true);
    setMatchProgress({ percent: 5, message: 'Connecting to Twelve Labs AI (Marengo 3.0)...' });

    try {
      const suggestions = await TwelveLabsService.matchLinesWithTwelveLabs(
        project.lines,
        project.allFrames,
        activeVideo,
        (prog) => {
          setMatchProgress(prog);
        }
      );
      setSemanticSuggestions(suggestions);
      setReviewModalOpen(true);
    } catch (err) {
      alert(
        `Twelve Labs AI Note: ${
          err.message || 'Failed to match frames.'
        }\n\nYou can also run Offline Fast Match if preferred.`
      );
    } finally {
      setIsMatching(false);
      setMatchProgress(null);
    }
  };


  // Run Offline Fast Match (Temporal + Luma Variance)
  const handleRunOfflineMatch = async () => {
    setChoiceModalOpen(false);
    setIsMatching(true);
    setMatchProgress({ percent: 10, message: 'Analyzing frame variance & dialogue timing...' });

    try {
      const suggestions = await SemanticFrameMatcher.matchLinesToFrames(
        project.lines,
        project.allFrames,
        (prog) => {
          setMatchProgress({
            percent: prog.percent,
            message: `Offline Match: Line ${prog.current}/${prog.total}...`,
          });
        }
      );
      setSemanticSuggestions(suggestions);
      setReviewModalOpen(true);
    } catch (err) {
      alert(`Auto-Match Error: ${err.message || 'Failed to match frames.'}`);
    } finally {
      setIsMatching(false);
      setMatchProgress(null);
    }
  };

  // Apply approved matches from Human-In-The-Loop review modal
  const handleApplySemanticMatches = (acceptedItems) => {
    if (!project || !acceptedItems.length) return;

    const updatedLines = [...project.lines];
    acceptedItems.forEach((item) => {
      if (updatedLines[item.lineIndex]) {
        updatedLines[item.lineIndex] = {
          ...updatedLines[item.lineIndex],
          boundFrame: item.suggestedFrame,
        };
      }
    });

    const updatedProj = {
      ...project,
      lines: updatedLines,
    };

    setProject(updatedProj);

    // Auto-save changes locally
    DesktopProjectStorageService.saveProject(updatedProj)
      .then(() => refreshSavedProjects())
      .catch((err) => console.warn('Auto-save error:', err));

    alert(`Success! Auto-matched and locked ${acceptedItems.length} screenshots to dialogue lines.`);
  };

  return (
    <div className="app-container">
      {!project && <Header onOpenTwelveLabsSettings={() => setTwelveLabsModalOpen(true)} />}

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
            onAutoTrimAll={handleAutoTrimAllLines}
            onUndoAutoTrim={handleUndoAutoTrim}
            canUndoAutoTrim={Boolean(previousLinesSnapshot)}
            onResetProject={handleResetProject}
            onSaveProject={handleSaveCurrentProject}
            onExportVideoClips={handleExportVideoClips}
            isExporting={isExportingClips}
            exportProgress={exportClipsProgress}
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
              onOpenTwelveLabsSettings={() => setTwelveLabsModalOpen(true)}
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

      {/* Semantic Auto-Match Review Modal (Human-In-The-Loop) */}
      <SemanticReviewModal
        isOpen={reviewModalOpen}
        onClose={() => setReviewModalOpen(false)}
        suggestions={semanticSuggestions}
        onApplyMatches={handleApplySemanticMatches}
      />

      {/* Twelve Labs API Key Settings Modal */}
      <TwelveLabsSettingsModal
        isOpen={twelveLabsModalOpen}
        onClose={() => setTwelveLabsModalOpen(false)}
      />

      {/* Auto Match Engine Choice Modal */}
      <AutoMatchChoiceModal
        isOpen={choiceModalOpen}
        onClose={() => setChoiceModalOpen(false)}
        onSelectTwelveLabs={handleRunTwelveLabsMatch}
        onSelectOffline={handleRunOfflineMatch}
        onOpenSettings={() => {
          setChoiceModalOpen(false);
          setTwelveLabsModalOpen(true);
        }}
      />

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
    </div>
  );
}
