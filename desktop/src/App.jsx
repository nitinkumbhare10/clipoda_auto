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
import { FolderOpen, Play, Trash2, CheckCircle2, Bookmark, Film, Sparkles, Scissors } from 'lucide-react';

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

  // Processing state
  const [isProcessing, setIsProcessing] = useState(false);
  const [processProgress, setProcessProgress] = useState(null);

  // Video clips export state
  const [isExportingClips, setIsExportingClips] = useState(false);
  const [exportClipsProgress, setExportClipsProgress] = useState('');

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

  // Apply permanent dark theme attribute to body
  useEffect(() => {
    document.body.setAttribute('data-theme', 'dark');
    refreshSavedProjects();
  }, []);

  const refreshSavedProjects = async () => {
    try {
      const list = await DesktopProjectStorageService.getSavedProjects();
      setSavedProjects(list);
    } catch (err) {
      console.warn('Failed to load saved projects:', err);
    }
  };

  const handleSelectVideo = (fileOrObj) => {
    setVideoFile(fileOrObj);
    setVideoName(fileOrObj.name || 'video.mp4');
    setProject(null);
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
      const newProj = await VideoFrameExtractor.processVideoWithSubtitles(
        videoFile,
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

  // Start Movie Video Clipper Mode (Direct Movie Trimming without extraction delay)
  const handleStartVideoClipper = () => {
    if (!videoFile) {
      alert('Please select a movie or video file.');
      return;
    }
    if (!subtitleContent.trim()) {
      alert('Please select or paste subtitles/script.');
      return;
    }

    const parsedLines = SubtitleParser.parse(subtitleContent);
    if (!parsedLines || parsedLines.length === 0) {
      alert('Could not parse any subtitle lines. Please check your subtitle content.');
      return;
    }

    const newProj = {
      id: `clipper_${Date.now()}`,
      type: 'video_clips',
      videoName,
      videoFile,
      subtitleFileName: subtitleFileName || 'Script',
      lines: parsedLines,
      allFrames: [],
      createdAt: Date.now(),
    };

    setProject(newProj);
    setActiveLineIndex(0);

    DesktopProjectStorageService.saveProject(newProj)
      .then(() => refreshSavedProjects())
      .catch((err) => console.warn('Failed to auto-save clipper project:', err));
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

    alert(`Success! Auto-trimmed and locked all ${updatedLines.length} lines to their dialogue subtitle timings.`);
  };

  const handleExportVideoClips = async () => {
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
    setExportClipsProgress(`Cutting and exporting ${lockedLines.length} video clips with FFmpeg...`);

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

      const clipsData = lockedLines.map((l) => ({
        index: l.index,
        startSec: l.boundClip.startSec,
        endSec: l.boundClip.endSec,
        formattedStart: l.boundClip.formattedStart,
        formattedEnd: l.boundClip.formattedEnd,
        lineText: l.text,
      }));

      const res = await window.electronAPI.batchTrimClips({
        videoPath,
        outputDir,
        clips: clipsData,
      });

      if (res && res.success) {
        alert(
          `Success! ${res.count} video clips exported into:\n${res.outputDir}\n\nFiles: 1.mp4, 2.mp4... + dialogue_manifest.txt.`
        );
      } else {
        throw new Error(res?.error || 'Failed to export video clips.');
      }
    } catch (err) {
      alert(`Export Error: ${err.message}`);
    } finally {
      setIsExportingClips(false);
      setExportClipsProgress('');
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

      <main className="app-content">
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

        {/* Project Review Viewer & Subtitle Lines List (When project is loaded) */}
        {project && project.type === 'video_clips' ? (
          <>
            <ClipodaVideoClipper
              project={project}
              lines={project.lines}
              activeLineIndex={activeLineIndex}
              onSelectLine={setActiveLineIndex}
              onBindClipToLine={handleBindClipToLine}
              onAutoTrimAll={handleAutoTrimAllLines}
              onResetProject={handleResetProject}
              onSaveProject={handleSaveCurrentProject}
              onExportVideoClips={handleExportVideoClips}
              isExporting={isExportingClips}
              exportProgress={exportClipsProgress}
            />

            <SubtitleLinesList
              lines={project.lines}
              activeLineIndex={activeLineIndex}
              onSelectLine={setActiveLineIndex}
              searchQuery={searchQuery}
              onChangeSearch={setSearchQuery}
              projectType="video_clips"
            />
          </>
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

      {/* Video Clips Export Loading Modal */}
      {isExportingClips && (
        <div className="fullscreen-modal-overlay" style={{ zIndex: 1200 }}>
          <div
            className="paste-modal-content"
            style={{
              maxWidth: '420px',
              textAlign: 'center',
              padding: '28px 24px',
              background: '#0d1117',
              border: '1px solid #30363d',
              borderRadius: '16px',
            }}
          >
            <Loader2
              size={36}
              color="#c084fc"
              className="spin"
              style={{ margin: '0 auto 16px auto', display: 'block' }}
            />
            <h3 style={{ fontSize: '16px', fontWeight: '700', color: '#f0f6fc', margin: '0 0 8px 0' }}>
              Exporting Video Clips
            </h3>
            <p style={{ fontSize: '13px', color: '#8b949e', margin: 0 }}>
              {exportClipsProgress || 'Cutting movie clips with FFmpeg...'}
            </p>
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
