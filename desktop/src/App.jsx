import React, { useState, useEffect } from 'react';
import { Header } from './components/Header';
import { VideoPickerCard } from './components/VideoPickerCard';
import { PasteSubtitlesModal } from './components/PasteSubtitlesModal';
import { ClipodaViewer } from './components/ClipodaViewer';
import { SubtitleLinesList } from './components/SubtitleLinesList';
import { VideoFrameExtractor } from './services/frameExtractor';
import { DesktopProjectStorageService } from './services/projectStorage';
import { SemanticFrameMatcher } from './services/semanticMatcher';
import { TwelveLabsService } from './services/twelveLabsService';
import { SemanticReviewModal } from './components/SemanticReviewModal';
import { TwelveLabsSettingsModal } from './components/TwelveLabsSettingsModal';
import { AutoMatchChoiceModal } from './components/AutoMatchChoiceModal';
import { FolderOpen, Play, Trash2, CheckCircle2, Bookmark, Film, Sparkles } from 'lucide-react';

export default function App() {
  const theme = 'dark';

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
                          style={{ cursor: 'pointer' }}
                        >
                          {item.previewUri ? (
                            <img src={item.previewUri} alt={item.videoName} />
                          ) : (
                            <Film size={22} color="#71717a" />
                          )}
                        </div>

                        <div className="saved-project-info" onClick={() => handleOpenSavedProject(item.id)}>
                          <div className="saved-project-name" title={item.videoName}>
                            {item.videoName}
                          </div>
                          <div className="saved-project-meta">
                            <span className={`saved-project-pill ${isDone ? 'pill-done' : 'pill-pending'}`}>
                              {isDone ? <CheckCircle2 size={11} /> : <Bookmark size={11} />}
                              {item.boundCount}/{item.totalLines} Locked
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
        {project && (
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
            />
          </>
        )}
      </main>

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
