import { Ionicons } from '@expo/vector-icons';
import * as DocumentPicker from 'expo-document-picker';
import * as FileSystem from 'expo-file-system';
import * as ImagePicker from 'expo-image-picker';
import * as Notifications from 'expo-notifications';
import React, { useMemo, useRef, useState, useEffect } from 'react';
import {
  ActivityIndicator,
  Alert,
  FlatList,
  Image,
  Keyboard,
  Modal,
  Platform,
  SafeAreaView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { ClipodaViewer } from '../components/ClipodaViewer';
import { PasteSubtitlesModal } from '../components/PasteSubtitlesModal';
import { SemanticReviewModal } from '../components/SemanticReviewModal';
import { TwelveLabsSettingsModal } from '../components/TwelveLabsSettingsModal';
import { AutoMatchChoiceModal } from '../components/AutoMatchChoiceModal';
import { VideoFrameExtractor } from '../services/clipodaService';
import { ProjectStorageService, SavedProjectSummary } from '../services/projectStorage';
import { SemanticFrameMatcher, SemanticMatchSuggestion } from '../services/semanticMatcher';
import { TwelveLabsService } from '../services/twelveLabsService';
import { ClipodaFrame, ClipodaProject, SubtitleLine } from '../types';

export interface ClipodaToolProps {
  onExit?: () => void;
  theme: 'dark' | 'light';
  colors: any;
  onProjectChange?: (isLoaded: boolean) => void;
}

type FilterMode = 'all' | 'unassigned' | 'locked';

export const ClipodaTool: React.FC<ClipodaToolProps> = ({ theme, colors, onProjectChange }) => {
  // Video selection state
  const [videoUri, setVideoUri] = useState<string | null>(null);
  const [videoName, setVideoName] = useState<string>('');
  const [videoDurationMs, setVideoDurationMs] = useState<number>(0);

  // Subtitle / Script selection state
  const [subtitleContent, setSubtitleContent] = useState<string>('');
  const [subtitleFileName, setSubtitleFileName] = useState<string>('');
  const [pasteModalVisible, setPasteModalVisible] = useState<boolean>(false);

  // Extraction Rate (1 to 5 frames/sec)
  const [fps, setFps] = useState<number>(2);

  // Processing state
  const [isProcessing, setIsProcessing] = useState<boolean>(false);
  const [processProgress, setProcessProgress] = useState<{
    currentShot: number;
    totalShots: number;
    percent: number;
  } | null>(null);

  // Active loaded project
  const [project, setProject] = useState<ClipodaProject | null>(null);
  const [activeLineIndex, setActiveLineIndex] = useState<number>(0);
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [filterMode, setFilterMode] = useState<FilterMode>('all'); // UX-2 / Tier 1

  // Export state & modal (UX-8 / Tier 2)
  const [isExporting, setIsExporting] = useState<boolean>(false);
  const [exportProgressText, setExportProgressText] = useState<string>('');

  // Semantic Auto-Match state
  const [isMatching, setIsMatching] = useState<boolean>(false);
  const [semanticSuggestions, setSemanticSuggestions] = useState<SemanticMatchSuggestion[]>([]);
  const [reviewModalVisible, setReviewModalVisible] = useState<boolean>(false);
  const [twelveLabsModalVisible, setTwelveLabsModalVisible] = useState<boolean>(false);
  const [choiceModalVisible, setChoiceModalVisible] = useState<boolean>(false);

  // Saved projects state
  const [savedProjects, setSavedProjects] = useState<SavedProjectSummary[]>([]);
  const [isSavingProject, setIsSavingProject] = useState<boolean>(false);

  const listRef = useRef<FlatList<SubtitleLine>>(null);

  const refreshSavedProjects = async () => {
    try {
      const list = await ProjectStorageService.getSavedProjects();
      setSavedProjects(list);
    } catch (err) {
      console.warn('Failed to load saved projects:', err);
    }
  };

  useEffect(() => {
    refreshSavedProjects();
  }, []);

  // Notify parent when project is loaded to hide top app header
  useEffect(() => {
    onProjectChange?.(!!project);
  }, [project, onProjectChange]);

  // 1. Pick Video from Gallery or Files
  const handlePickVideo = async () => {
    try {
      const res = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ['videos'],
        allowsEditing: false,
        quality: 1,
      });

      if (!res.canceled && res.assets && res.assets.length > 0) {
        const asset = res.assets[0];
        let finalUri = asset.uri;

        if (finalUri.startsWith('content://')) {
          const dest = `${FileSystem.cacheDirectory}clipoda_${Date.now()}.mp4`;
          try {
            await FileSystem.copyAsync({
              from: finalUri,
              to: dest,
            });
            finalUri = dest;
          } catch (copyErr) {
            console.warn('Failed to copy picked video:', copyErr);
          }
        }

        setVideoUri(finalUri);
        const name = asset.fileName || `video_${Date.now()}.mp4`;
        setVideoName(name);
        const dur = asset.duration || 0;
        setVideoDurationMs(dur);
        setProject(null);
      }
    } catch (err: any) {
      Alert.alert('Video Error', err.message || 'Could not pick video.');
    }
  };

  // 2. Pick Subtitle or TXT Script File
  const handlePickSubtitleFile = async () => {
    try {
      const res = await DocumentPicker.getDocumentAsync({
        type: ['*/*'],
        copyToCacheDirectory: true,
      });

      if (!res.canceled && res.assets && res.assets.length > 0) {
        const file = res.assets[0];
        const content = await FileSystem.readAsStringAsync(file.uri, {
          encoding: FileSystem.EncodingType.UTF8,
        });

        if (!content.trim()) {
          Alert.alert('Empty File', 'The selected file is empty.');
          return;
        }

        setSubtitleContent(content);
        setSubtitleFileName(file.name);
        setProject(null);
      }
    } catch (err: any) {
      Alert.alert('File Error', err.message || 'Could not read subtitle / script file.');
    }
  };

  // 3. Start whole-video screenshot extraction
  const handleStartProcessing = async () => {
    if (!videoUri) {
      Alert.alert('No Video', 'Please select a video file.');
      return;
    }

    if (!subtitleContent.trim()) {
      Alert.alert('No Subtitles / Script', 'Please select or paste subtitles or a TXT script.');
      return;
    }

    try {
      const { status } = await Notifications.getPermissionsAsync();
      if (status !== 'granted') {
        await Notifications.requestPermissionsAsync();
      }
    } catch {
      // ignore
    }

    Keyboard.dismiss();
    setIsProcessing(true);
    setProcessProgress({ currentShot: 0, totalShots: 0, percent: 0 });

    try {
      let activeUri = videoUri;
      if (activeUri.startsWith('content://')) {
        const dest = `${FileSystem.cacheDirectory}clipoda_active_${Date.now()}.mp4`;
        try {
          await FileSystem.copyAsync({
            from: activeUri,
            to: dest,
          });
          activeUri = dest;
        } catch (copyErr) {
          console.warn('Failed to cache video before processing:', copyErr);
        }
      }

      const newProj = await VideoFrameExtractor.processVideoWithSubtitles(
        activeUri,
        videoName,
        videoDurationMs,
        subtitleContent,
        fps,
        (progress) => {
          setProcessProgress(progress);
        }
      );

      setProject(newProj);
      setActiveLineIndex(0);
      setFilterMode('all');

      // Persist new project to local storage
      ProjectStorageService.saveProject(newProj)
        .then(() => refreshSavedProjects())
        .catch((err) => console.warn('Failed to auto-save extracted project:', err));
    } catch (err: any) {
      Alert.alert('Notice', err.message || 'Failed to extract video screenshots.');
    } finally {
      setIsProcessing(false);
      setProcessProgress(null);
    }
  };

  // 4. Bind / Lock a frame with a line
  const handleBindFrameToLine = (lineIndex: number, frame: ClipodaFrame | null) => {
    if (!project) return;

    const updatedLines = [...project.lines];
    if (updatedLines[lineIndex]) {
      updatedLines[lineIndex] = {
        ...updatedLines[lineIndex],
        boundFrame: frame,
      };
    }
    const updatedProj: ClipodaProject = {
      ...project,
      lines: updatedLines,
    };

    setProject(updatedProj);

    // Auto-persist changes locally
    ProjectStorageService.saveProject(updatedProj)
      .then(() => refreshSavedProjects())
      .catch((err) => console.warn('Auto-save error:', err));
  };

  // Explicit Save Current Project
  const handleSaveCurrentProject = async () => {
    if (!project) return;
    try {
      setIsSavingProject(true);
      await ProjectStorageService.saveProject(project);
      await refreshSavedProjects();
      Alert.alert(
        'Project Saved! 💾',
        'All extracted screenshots and locked lines are saved locally on your device.'
      );
    } catch (err: any) {
      Alert.alert('Save Error', err.message || 'Failed to save project locally.');
    } finally {
      setIsSavingProject(false);
    }
  };

  // Open / Resume a saved project
  const handleOpenSavedProject = async (id: string) => {
    try {
      const loaded = await ProjectStorageService.loadProject(id);
      if (loaded) {
        setProject(loaded);
        setActiveLineIndex(0);
        setFilterMode('all');
      } else {
        Alert.alert('Error', 'Could not open saved project.');
      }
    } catch (err: any) {
      Alert.alert('Error', err.message || 'Failed to open saved project.');
    }
  };

  // Delete a saved project
  const handleDeleteSavedProject = (id: string, name: string) => {
    Alert.alert(
      'Delete Saved Project?',
      `Are you sure you want to delete "${name}"? This will permanently remove its saved screenshots and locked lines from your device.`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Delete',
          style: 'destructive',
          onPress: async () => {
            await ProjectStorageService.deleteProject(id);
            await refreshSavedProjects();
          },
        },
      ]
    );
  };

  // Start AI Semantic Auto-Match - Open Choice Modal
  const handleStartAutoMatch = () => {
    if (!project || !project.lines.length || !project.allFrames.length) {
      Alert.alert('Notice', 'Please load video screenshots and subtitle lines first.');
      return;
    }
    setChoiceModalVisible(true);
  };

  // Run Twelve Labs Multimodal AI Matching
  const handleRunTwelveLabsMatch = async () => {
    if (!project) return;
    setChoiceModalVisible(false);

    const apiKey = await TwelveLabsService.getApiKey();
    if (!apiKey) {
      setTwelveLabsModalVisible(true);
      return;
    }

    setIsMatching(true);
    try {
      const suggestions = await TwelveLabsService.matchLinesWithTwelveLabs(
        project.lines,
        project.allFrames,
        project.videoName
      );
      setSemanticSuggestions(suggestions);
      setReviewModalVisible(true);
    } catch (err: any) {
      Alert.alert(
        'Twelve Labs AI Note',
        err.message || 'Twelve Labs matching failed. You can also run Offline Smart Match.'
      );
    } finally {
      setIsMatching(false);
    }
  };

  // Run Offline Fast Match
  const handleRunOfflineMatch = () => {
    if (!project) return;
    setChoiceModalVisible(false);
    setIsMatching(true);
    try {
      const suggestions = SemanticFrameMatcher.matchLinesToFrames(
        project.lines,
        project.allFrames
      );
      setSemanticSuggestions(suggestions);
      setReviewModalVisible(true);
    } catch (err: any) {
      Alert.alert('Auto-Match Error', err.message || 'Could not auto-match frames.');
    } finally {
      setIsMatching(false);
    }
  };

  // Apply approved matches from Human-In-The-Loop review modal
  const handleApplySemanticMatches = (accepted: SemanticMatchSuggestion[]) => {
    if (!project || !accepted.length) return;

    const updatedLines = [...project.lines];
    accepted.forEach((item) => {
      if (updatedLines[item.lineIndex]) {
        updatedLines[item.lineIndex] = {
          ...updatedLines[item.lineIndex],
          boundFrame: item.suggestedFrame,
        };
      }
    });

    const updatedProj: ClipodaProject = {
      ...project,
      lines: updatedLines,
    };

    setProject(updatedProj);

    // Auto-save changes locally
    ProjectStorageService.saveProject(updatedProj)
      .then(() => refreshSavedProjects())
      .catch((err) => console.warn('Auto-save error:', err));

    Alert.alert(
      'Auto-Match Applied! ✨',
      `Successfully matched and locked ${accepted.length} screenshots to dialogue lines.`
    );
  };

  // 5. Export ONLY bound screenshots sequentially: 1.jpg, 2.jpg, 3.jpg ...
  const handleExportBoundScreenshots = async () => {
    if (!project) return;

    const boundCount = project.lines.filter((l) => !!l.boundFrame?.uri).length;
    if (boundCount === 0) {
      Alert.alert('No Locked Screenshots', 'Please lock at least one screenshot to a line before saving.');
      return;
    }

    setIsExporting(true);
    setExportProgressText('Preparing sequential ZIP archive...');

    try {
      await VideoFrameExtractor.exportBoundScreenshotsZip(project.lines, (text) => {
        setExportProgressText(text);
      });
      Alert.alert(
        'Export Complete! 📦',
        `Successfully packaged ${boundCount} bound screenshots in sequential order (1.jpg, 2.jpg, 3.jpg...).`
      );
    } catch (err: any) {
      Alert.alert('Export Error', err.message || 'Could not export screenshots.');
    } finally {
      setIsExporting(false);
      setExportProgressText('');
    }
  };

  // Counts
  const totalLinesCount = project?.lines.length || 0;
  const boundLinesCount = useMemo(() => {
    if (!project) return 0;
    return project.lines.filter((l) => !!l.boundFrame?.uri).length;
  }, [project]);
  const unassignedCount = totalLinesCount - boundLinesCount;
  const isAllLocked = totalLinesCount > 0 && boundLinesCount === totalLinesCount;

  // Filter lines by search query AND status tabs (UX-2, UI-14)
  const filteredLines = useMemo(() => {
    if (!project) return [];

    let list = project.lines;

    // Filter Mode
    if (filterMode === 'unassigned') {
      list = list.filter((l) => !l.boundFrame?.uri);
    } else if (filterMode === 'locked') {
      list = list.filter((l) => !!l.boundFrame?.uri);
    }

    // Search query
    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase().trim();
      list = list.filter(
        (l) => l.text.toLowerCase().includes(q) || (l.formattedStart && l.formattedStart.includes(q))
      );
    }

    return list;
  }, [project, searchQuery, filterMode]);

  // Safe Project Reset Warning (UX-7 / Tier 2)
  const handleResetProject = () => {
    const warningMsg =
      boundLinesCount > 0
        ? `You have ${boundLinesCount} locked screenshots. Starting a new project will discard them.`
        : 'Load another video and script?';

    Alert.alert('New Project', warningMsg, [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Discard & New',
        style: 'destructive',
        onPress: () => {
          setProject(null);
          setVideoUri(null);
          setSubtitleContent('');
          setSubtitleFileName('');
          setFilterMode('all');
        },
      },
    ]);
  };

  return (
    <SafeAreaView style={[styles.container, { backgroundColor: colors.bg }]}>
      <FlatList
        ref={listRef}
        data={project ? filteredLines : []}
        keyExtractor={(item) => item.id}
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="on-drag" // UX-11 / Tier 2
        ListHeaderComponent={
          <View>
            {/* Input Selection Card (When no project is loaded) */}
            {!project && (
              <View
                style={[
                  styles.inputCard,
                  {
                    backgroundColor: colors.card,
                    borderColor: colors.cardBorder,
                  },
                ]}
              >
                {/* 1. Video Selection */}
                <TouchableOpacity
                  style={[
                    styles.minimalPicker,
                    {
                      backgroundColor: videoUri ? colors.cyan + '12' : colors.inputBg,
                      borderColor: videoUri ? colors.cyan : colors.inputBorder,
                    },
                  ]}
                  onPress={handlePickVideo}
                  activeOpacity={0.8}
                >
                  <Ionicons
                    name={videoUri ? 'videocam' : 'videocam-outline'}
                    size={20}
                    color={videoUri ? colors.cyan : colors.textMuted}
                  />
                  <Text
                    style={[
                      styles.minimalPickerText,
                      { color: videoUri ? colors.cyan : colors.text, flex: 1 },
                    ]}
                    numberOfLines={1}
                  >
                    {videoUri ? videoName : 'Select Video File'}
                  </Text>
                  {videoUri && <Ionicons name="checkmark-circle" size={18} color={colors.cyan} />}
                </TouchableOpacity>

                {/* 2. Subtitle or TXT Script Selection */}
                <View style={styles.subtitleRow}>
                  <TouchableOpacity
                    style={[
                      styles.minimalPicker,
                      {
                        flex: 1,
                        backgroundColor: subtitleContent ? colors.cyan + '12' : colors.inputBg,
                        borderColor: subtitleContent ? colors.cyan : colors.inputBorder,
                      },
                    ]}
                    onPress={handlePickSubtitleFile}
                    activeOpacity={0.8}
                  >
                    <Ionicons
                      name={subtitleContent ? 'document-text' : 'document-text-outline'}
                      size={20}
                      color={subtitleContent ? colors.cyan : colors.textMuted}
                    />
                    <Text
                      style={[
                        styles.minimalPickerText,
                        { color: subtitleContent ? colors.cyan : colors.text, flex: 1 },
                      ]}
                      numberOfLines={1}
                    >
                      {subtitleFileName ||
                        (subtitleContent ? 'Subtitles / Script Loaded' : 'Select .srt, .vtt, or .txt')}
                    </Text>
                    {subtitleContent && <Ionicons name="checkmark-circle" size={18} color={colors.cyan} />}
                  </TouchableOpacity>

                  <TouchableOpacity
                    style={[
                      styles.minimalPasteBtn,
                      {
                        backgroundColor: colors.inputBg,
                        borderColor: colors.inputBorder,
                      },
                    ]}
                    onPress={() => setPasteModalVisible(true)}
                    activeOpacity={0.8}
                  >
                    <Ionicons name="clipboard-outline" size={16} color={colors.cyan} />
                    <Text style={[styles.minimalPasteText, { color: colors.cyan }]}>Paste</Text>
                  </TouchableOpacity>
                </View>

                {/* 3. Extraction Rate Stepper (1 to 5 FPS) */}
                <View
                  style={[
                    styles.stepperContainer,
                    {
                      backgroundColor: colors.inputBg,
                      borderColor: colors.inputBorder,
                    },
                  ]}
                >
                  <View style={styles.stepperLabelRow}>
                    <Ionicons name="flash-outline" size={18} color={colors.cyan} />
                    <Text style={[styles.stepperLabel, { color: colors.text }]}>Rate</Text>
                  </View>

                  <View style={styles.stepperControls}>
                    <TouchableOpacity
                      style={[
                        styles.stepBtn,
                        {
                          backgroundColor: colors.card,
                          borderColor: colors.cardBorder,
                          opacity: fps <= 1 ? 0.3 : 1,
                        },
                      ]}
                      disabled={fps <= 1}
                      onPress={() => setFps((prev) => Math.max(1, prev - 1))}
                    >
                      <Ionicons name="remove" size={16} color={colors.text} />
                    </TouchableOpacity>

                    <View style={styles.stepValueBadge}>
                      <Text style={[styles.stepValueNumber, { color: colors.cyan }]}>{fps}</Text>
                      <Text style={[styles.stepValueUnit, { color: colors.textMuted }]}>/ s</Text>
                    </View>

                    <TouchableOpacity
                      style={[
                        styles.stepBtn,
                        {
                          backgroundColor: colors.card,
                          borderColor: colors.cardBorder,
                          opacity: fps >= 5 ? 0.3 : 1,
                        },
                      ]}
                      disabled={fps >= 5}
                      onPress={() => setFps((prev) => Math.min(5, prev + 1))}
                    >
                      <Ionicons name="add" size={16} color={colors.text} />
                    </TouchableOpacity>
                  </View>
                </View>

                {/* Processing Indicator */}
                {isProcessing && processProgress && (
                  <View
                    style={[
                      styles.progressBox,
                      {
                        backgroundColor: colors.inputBg,
                        borderColor: colors.inputBorder,
                      },
                    ]}
                  >
                    <ActivityIndicator size="small" color={colors.cyan} style={{ marginRight: 10 }} />
                    <View style={{ flex: 1 }}>
                      <View style={{ flexDirection: 'row', justifyContent: 'space-between', marginBottom: 4 }}>
                        <Text style={[styles.progressText, { color: colors.text }]}>
                          Extracting Video Screenshots ({processProgress.percent}%)
                        </Text>
                        <Text style={[styles.progressCounter, { color: colors.cyan }]}>
                          Shot {processProgress.currentShot} of {processProgress.totalShots}
                        </Text>
                      </View>
                      <View style={[styles.progressBarTrack, { backgroundColor: colors.cardBorder }]}>
                        <View
                          style={[
                            styles.progressBarFill,
                            {
                              backgroundColor: colors.cyan,
                              width: `${processProgress.percent}%`,
                            },
                          ]}
                        />
                      </View>
                    </View>
                  </View>
                )}

                {/* Extract Button */}
                <TouchableOpacity
                  style={[
                    styles.startBtn,
                    {
                      backgroundColor: colors.btnPrimaryBg,
                      opacity: videoUri && subtitleContent.trim() && !isProcessing ? 1 : 0.5,
                    },
                  ]}
                  disabled={!videoUri || !subtitleContent.trim() || isProcessing}
                  onPress={handleStartProcessing}
                  activeOpacity={0.8}
                >
                  {isProcessing ? (
                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                      <ActivityIndicator size="small" color={colors.btnPrimaryText} />
                      <Text style={[styles.startBtnText, { color: colors.btnPrimaryText }]}>
                        Extracting Frames...
                      </Text>
                    </View>
                  ) : (
                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                      <Ionicons name="sparkles" size={18} color={colors.btnPrimaryText} />
                      <Text style={[styles.startBtnText, { color: colors.btnPrimaryText }]}>
                        Extract Video Screenshots
                      </Text>
                    </View>
                  )}
                </TouchableOpacity>
              </View>
            )}

            {/* Saved Projects Section (when on input screen) */}
            {!project && savedProjects.length > 0 && (
              <View style={styles.savedProjectsSection}>
                <View style={styles.savedProjectsHeader}>
                  <View style={styles.savedProjectsTitleRow}>
                    <Ionicons name="folder-open-outline" size={18} color={colors.cyan} />
                    <Text style={[styles.savedProjectsTitle, { color: colors.text }]}>
                      Saved Projects
                    </Text>
                  </View>
                  <View style={[styles.savedProjectsCountBadge, { backgroundColor: colors.cyan + '20' }]}>
                    <Text style={[styles.savedProjectsCountText, { color: colors.cyan }]}>
                      {savedProjects.length}
                    </Text>
                  </View>
                </View>

                {savedProjects.map((item) => {
                  const isDone = item.totalLines > 0 && item.boundCount === item.totalLines;
                  const dateStr = new Date(item.savedAt).toLocaleDateString(undefined, {
                    month: 'short',
                    day: 'numeric',
                    hour: '2-digit',
                    minute: '2-digit',
                  });

                  return (
                    <View
                      key={item.id}
                      style={[
                        styles.savedProjectCard,
                        {
                          backgroundColor: colors.card,
                          borderColor: colors.cardBorder,
                        },
                      ]}
                    >
                      {/* Thumbnail Preview */}
                      <TouchableOpacity
                        activeOpacity={0.8}
                        onPress={() => handleOpenSavedProject(item.id)}
                        style={styles.savedProjectThumbWrapper}
                      >
                        {item.previewUri ? (
                          <Image
                            source={{ uri: item.previewUri }}
                            style={styles.savedProjectThumb}
                            resizeMode="cover"
                          />
                        ) : (
                          <View
                            style={[
                              styles.savedProjectThumb,
                              styles.savedProjectThumbPlaceholder,
                              { backgroundColor: colors.inputBg },
                            ]}
                          >
                            <Ionicons name="film-outline" size={20} color={colors.textMuted} />
                          </View>
                        )}
                      </TouchableOpacity>

                      {/* Project Info */}
                      <TouchableOpacity
                        activeOpacity={0.8}
                        onPress={() => handleOpenSavedProject(item.id)}
                        style={styles.savedProjectInfo}
                      >
                        <Text style={[styles.savedProjectName, { color: colors.text }]} numberOfLines={1}>
                          {item.videoName}
                        </Text>
                        {item.subtitleFileName ? (
                          <Text
                            style={[styles.savedProjectSubtitle, { color: colors.textMuted }]}
                            numberOfLines={1}
                          >
                            {item.subtitleFileName}
                          </Text>
                        ) : null}

                        <View style={styles.savedProjectMetaRow}>
                          <View
                            style={[
                              styles.savedProjectPill,
                              {
                                backgroundColor: isDone ? '#10B98120' : colors.cyan + '18',
                                borderColor: isDone ? '#10B98150' : colors.cyan + '40',
                              },
                            ]}
                          >
                            <Ionicons
                              name={isDone ? 'checkmark-circle' : 'bookmark-outline'}
                              size={11}
                              color={isDone ? '#10B981' : colors.cyan}
                            />
                            <Text
                              style={[
                                styles.savedProjectPillText,
                                { color: isDone ? '#10B981' : colors.cyan },
                              ]}
                            >
                              {item.boundCount}/{item.totalLines} Locked
                            </Text>
                          </View>

                          <Text style={[styles.savedProjectDate, { color: colors.textMuted }]}>
                            {dateStr}
                          </Text>
                        </View>
                      </TouchableOpacity>

                      {/* Actions */}
                      <View style={styles.savedProjectActions}>
                        <TouchableOpacity
                          style={[styles.savedProjectOpenBtn, { backgroundColor: colors.cyan }]}
                          onPress={() => handleOpenSavedProject(item.id)}
                          activeOpacity={0.8}
                          accessibilityLabel="Open Project"
                        >
                          <Ionicons name="play" size={13} color="#000" />
                        </TouchableOpacity>

                        <TouchableOpacity
                          style={[styles.savedProjectDeleteBtn, { backgroundColor: '#EF444415' }]}
                          onPress={() => handleDeleteSavedProject(item.id, item.videoName)}
                          activeOpacity={0.7}
                          accessibilityLabel="Delete Project"
                        >
                          <Ionicons name="trash-outline" size={15} color="#EF4444" />
                        </TouchableOpacity>
                      </View>
                    </View>
                  );
                })}
              </View>
            )}

            {/* Top Workspace Header: Canvas & Filmstrip Viewer */}
            {project && (
              <View>
                {/* Top Canvas & Filmstrip Viewer */}
                <ClipodaViewer
                  lines={project.lines}
                  allFrames={project.allFrames}
                  activeLineIndex={activeLineIndex}
                  onSelectLine={(idx) => setActiveLineIndex(idx)}
                  onBindFrameToLine={handleBindFrameToLine}
                  colors={colors}
                  theme={theme}
                  videoName={project.videoName}
                  onResetProject={handleResetProject}
                  onSaveProject={handleSaveCurrentProject}
                  isSavingProject={isSavingProject}
                  onStartAutoMatch={handleStartAutoMatch}
                  isMatching={isMatching}
                />

                {/* Filter Tabs & Search Header (UI-14, UX-2) */}
                <View style={styles.listFilterSection}>
                  <View style={styles.filterTabsRow}>
                    <TouchableOpacity
                      style={[
                        styles.filterTabPill,
                        filterMode === 'all'
                          ? { backgroundColor: colors.cyan + '20', borderColor: colors.cyan }
                          : { backgroundColor: colors.inputBg, borderColor: colors.inputBorder },
                      ]}
                      onPress={() => setFilterMode('all')}
                      activeOpacity={0.7}
                    >
                      <Text
                        style={[
                          styles.filterTabText,
                          { color: filterMode === 'all' ? colors.cyan : colors.textMuted },
                        ]}
                      >
                        All ({totalLinesCount})
                      </Text>
                    </TouchableOpacity>

                    <TouchableOpacity
                      style={[
                        styles.filterTabPill,
                        filterMode === 'unassigned'
                          ? { backgroundColor: '#F59E0B20', borderColor: '#F59E0B' }
                          : { backgroundColor: colors.inputBg, borderColor: colors.inputBorder },
                      ]}
                      onPress={() => setFilterMode('unassigned')}
                      activeOpacity={0.7}
                    >
                      <Text
                        style={[
                          styles.filterTabText,
                          { color: filterMode === 'unassigned' ? '#F59E0B' : colors.textMuted },
                        ]}
                      >
                        Unbound ({unassignedCount})
                      </Text>
                    </TouchableOpacity>

                    <TouchableOpacity
                      style={[
                        styles.filterTabPill,
                        filterMode === 'locked'
                          ? { backgroundColor: '#10B98120', borderColor: '#10B981' }
                          : { backgroundColor: colors.inputBg, borderColor: colors.inputBorder },
                      ]}
                      onPress={() => setFilterMode('locked')}
                      activeOpacity={0.7}
                    >
                      <Text
                        style={[
                          styles.filterTabText,
                          { color: filterMode === 'locked' ? '#10B981' : colors.textMuted },
                        ]}
                      >
                        Locked ({boundLinesCount})
                      </Text>
                    </TouchableOpacity>
                  </View>

                  {/* Responsive Search Input */}
                  <View
                    style={[
                      styles.searchBar,
                      {
                        backgroundColor: colors.inputBg,
                        borderColor: colors.inputBorder,
                      },
                    ]}
                  >
                    <Ionicons name="search" size={14} color={colors.textMuted} style={{ marginRight: 6 }} />
                    <TextInput
                      style={[styles.searchInput, { color: colors.text }]}
                      placeholder="Search lines or time..."
                      placeholderTextColor={colors.textMuted}
                      value={searchQuery}
                      onChangeText={setSearchQuery}
                    />
                    {searchQuery ? (
                      <TouchableOpacity onPress={() => setSearchQuery('')} hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}>
                        <Ionicons name="close-circle" size={16} color={colors.textMuted} />
                      </TouchableOpacity>
                    ) : null}
                  </View>
                </View>
              </View>
            )}
          </View>
        }
        renderItem={({ item }) => {
          const isSelected = activeLineIndex === item.index;
          const isBound = !!item.boundFrame?.uri;

          return (
            <TouchableOpacity
              style={[
                styles.lineCard,
                {
                  backgroundColor: isSelected ? colors.cyan + '10' : colors.card,
                  borderColor: isSelected ? colors.cyan : colors.cardBorder,
                },
              ]}
              onPress={() => setActiveLineIndex(item.index)}
              activeOpacity={0.8}
            >
              {/* Active accent vertical pip (UI-6 / Tier 1) */}
              {isSelected && <View style={[styles.activeAccentBar, { backgroundColor: colors.cyan }]} />}

              {/* Left: 16:9 Video-Ratio Thumbnail Card (UI-8 / Tier 2) */}
              <View style={styles.lineCardThumbContainer}>
                {isBound ? (
                  <Image source={{ uri: item.boundFrame!.uri }} style={styles.lineCardThumb} resizeMode="cover" />
                ) : (
                  <View style={[styles.lineCardThumbPlaceholder, { backgroundColor: colors.inputBg }]}>
                    <Ionicons name="image-outline" size={20} color={colors.textMuted} />
                  </View>
                )}
                {isBound && (
                  <View style={styles.lineCardLockBadge}>
                    <Text style={styles.lineCardLockNumber}>{item.index + 1}</Text>
                  </View>
                )}
              </View>

              {/* Middle: Line Details & Clean Typography (UI-7) */}
              <View style={styles.lineCardMiddle}>
                <View style={styles.lineCardMetaRow}>
                  <View
                    style={[
                      styles.lineNumBadge,
                      {
                        backgroundColor: isSelected ? colors.cyan : colors.inputBg,
                      },
                    ]}
                  >
                    <Text
                      style={[
                        styles.lineNumText,
                        { color: isSelected ? '#000' : colors.text },
                      ]}
                    >
                      Line {item.index + 1}
                    </Text>
                  </View>

                  {/* Micro-Capsule Status Badge (UI-12) */}
                  {isBound ? (
                    <View style={styles.boundStatusPill}>
                      <Ionicons name="lock-closed" size={10} color="#10B981" />
                      <Text style={styles.lineBoundStatus}>
                        Shot #{item.boundFrame!.index + 1}
                      </Text>
                    </View>
                  ) : (
                    <View style={styles.unboundStatusPill}>
                      <Text style={[styles.lineUnboundStatus, { color: '#F59E0B' }]}>
                        Unassigned
                      </Text>
                    </View>
                  )}
                </View>

                <Text style={[styles.lineText, { color: colors.text }]} numberOfLines={2}>
                  "{item.text}"
                </Text>
              </View>

              {/* 1-Tap Unbind / Clear button on Line Card (UX-12 / Tier 2) */}
              {isBound && (
                <TouchableOpacity
                  style={styles.cardUnbindBtn}
                  onPress={(e) => {
                    e.stopPropagation();
                    handleBindFrameToLine(item.index, null);
                  }}
                  hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
                  accessibilityLabel="Unbind screenshot from this line"
                >
                  <Ionicons name="close-circle-outline" size={18} color={colors.textMuted} />
                </TouchableOpacity>
              )}

              {/* Right: Active indicator arrow */}
              <Ionicons
                name={isSelected ? 'radio-button-on' : 'chevron-forward'}
                size={18}
                color={isSelected ? colors.cyan : colors.textMuted + '80'}
              />
            </TouchableOpacity>
          );
        }}
        ListEmptyComponent={
          project && filteredLines.length === 0 ? (
            <View style={styles.emptyContainer}>
              <Ionicons name="filter-outline" size={32} color={colors.textMuted} />
              <Text style={[styles.emptyText, { color: colors.textMuted }]}>
                No lines match the selected filter.
              </Text>
            </View>
          ) : null
        }
        contentContainerStyle={{ paddingBottom: 110 }}
      />

      {/* 6. BOTTOM STICKY BAR: Red when incomplete, Green when 100% complete */}
      {project && (
        <View
          style={[
            styles.bottomSaveBar,
            {
              backgroundColor: colors.card,
              borderTopColor: colors.cardBorder,
              paddingBottom: Platform.OS === 'ios' ? 26 : 14,
            },
          ]}
        >
          <TouchableOpacity
            style={[
              styles.saveZipButton,
              {
                backgroundColor: isAllLocked ? '#10B981' : '#EF4444',
                opacity: boundLinesCount > 0 && !isExporting ? 1 : 0.6,
              },
            ]}
            disabled={boundLinesCount === 0 || isExporting}
            onPress={handleExportBoundScreenshots}
            activeOpacity={0.85}
          >
            {isExporting ? (
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                <ActivityIndicator size="small" color="#FFF" />
                <Text style={[styles.saveZipButtonText, { color: '#FFF' }]}>
                  {exportProgressText || 'Compressing ZIP...'}
                </Text>
              </View>
            ) : (
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                <Ionicons name="archive" size={20} color="#FFF" />
                <Text
                  style={[
                    styles.saveZipButtonText,
                    { color: '#FFF' },
                  ]}
                >
                  Save Locked Screenshots ({boundLinesCount}/{totalLinesCount})
                </Text>
              </View>
            )}
          </TouchableOpacity>
        </View>
      )}

      {/* Export Loading Modal Overlay (UX-8 / Tier 2) */}
      <Modal visible={isExporting} transparent animationType="fade">
        <View style={styles.exportModalOverlay}>
          <View style={[styles.exportModalCard, { backgroundColor: colors.card, borderColor: colors.cardBorder }]}>
            <ActivityIndicator size="large" color={colors.cyan} style={{ marginBottom: 14 }} />
            <Text style={[styles.exportModalTitle, { color: colors.text }]}>Packaging Screenshots</Text>
            <Text style={[styles.exportModalSub, { color: colors.textMuted }]}>{exportProgressText}</Text>
          </View>
        </View>
      </Modal>

      {/* Paste Subtitles Modal */}
      <PasteSubtitlesModal
        visible={pasteModalVisible}
        onClose={() => setPasteModalVisible(false)}
        onSubmit={(pasted) => {
          setSubtitleContent(pasted);
          setSubtitleFileName('Pasted Script');
          setProject(null);
        }}
        colors={colors}
        theme={theme}
      />

      {/* Semantic Auto-Match Review Modal (Human-In-The-Loop) */}
      <SemanticReviewModal
        visible={reviewModalVisible}
        onClose={() => setReviewModalVisible(false)}
        suggestions={semanticSuggestions}
        onApplyMatches={handleApplySemanticMatches}
        colors={colors}
      />

      {/* Twelve Labs Settings Modal */}
      <TwelveLabsSettingsModal
        visible={twelveLabsModalVisible}
        onClose={() => setTwelveLabsModalVisible(false)}
        colors={colors}
      />

      {/* Auto Match Engine Choice Modal */}
      <AutoMatchChoiceModal
        visible={choiceModalVisible}
        onClose={() => setChoiceModalVisible(false)}
        colors={colors}
        onSelectTwelveLabs={handleRunTwelveLabsMatch}
        onSelectOffline={handleRunOfflineMatch}
        onOpenSettings={() => {
          setChoiceModalVisible(false);
          setTwelveLabsModalVisible(true);
        }}
      />
    </SafeAreaView>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  inputCard: {
    margin: 16,
    borderRadius: 16,
    borderWidth: 1,
    padding: 16,
    gap: 12,
  },
  minimalPicker: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 14,
    paddingVertical: 12,
    borderRadius: 12,
    borderWidth: 1,
    gap: 10,
  },
  minimalPickerText: {
    fontSize: 14,
    fontWeight: '600',
  },
  subtitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  minimalPasteBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 14,
    paddingVertical: 12,
    borderRadius: 12,
    borderWidth: 1,
    gap: 6,
  },
  minimalPasteText: {
    fontSize: 13,
    fontWeight: '700',
  },
  stepperContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderRadius: 12,
    borderWidth: 1,
  },
  stepperLabelRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  stepperLabel: {
    fontSize: 14,
    fontWeight: '600',
  },
  stepperControls: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  stepBtn: {
    width: 32,
    height: 32,
    borderRadius: 8,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  stepValueBadge: {
    flexDirection: 'row',
    alignItems: 'baseline',
    gap: 3,
  },
  stepValueNumber: {
    fontSize: 18,
    fontWeight: '800',
  },
  stepValueUnit: {
    fontSize: 12,
  },
  progressBox: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 12,
    borderRadius: 12,
    borderWidth: 1,
  },
  progressText: {
    fontSize: 12,
    fontWeight: '600',
  },
  progressCounter: {
    fontSize: 11,
    fontWeight: '700',
  },
  progressBarTrack: {
    height: 6,
    borderRadius: 3,
    overflow: 'hidden',
    marginTop: 4,
  },
  progressBarTrackElevated: {
    height: 8,
    borderRadius: 4,
    overflow: 'hidden',
    marginTop: 6,
  },
  progressBarFill: {
    height: '100%',
    borderRadius: 4,
  },
  startBtn: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 14,
    borderRadius: 12,
    marginTop: 4,
  },
  startBtnText: {
    fontSize: 15,
    fontWeight: '700',
  },
  boundProgressCard: {
    marginHorizontal: 16,
    marginTop: 8,
    marginBottom: 4,
    padding: 12,
    borderRadius: 14,
    borderWidth: 1,
  },
  boundProgressHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  boundProgressTitle: {
    fontSize: 13,
    fontWeight: '700',
  },
  boundProgressPercent: {
    fontSize: 12,
    fontWeight: '700',
  },
  allDoneBadge: {
    backgroundColor: 'rgba(16, 185, 129, 0.2)',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 6,
  },
  allDoneBadgeText: {
    color: '#10B981',
    fontSize: 11,
    fontWeight: '700',
  },
  listFilterSection: {
    paddingHorizontal: 16,
    paddingTop: 10,
    paddingBottom: 8,
    gap: 8,
  },
  filterTabsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  filterTabPill: {
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 8,
    borderWidth: 1,
  },
  filterTabText: {
    fontSize: 12,
    fontWeight: '700',
  },
  searchBar: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 10,
    paddingVertical: 7,
    borderRadius: 10,
    borderWidth: 1,
  },
  searchInput: {
    flex: 1,
    fontSize: 13,
    padding: 0,
  },
  lineCard: {
    flexDirection: 'row',
    alignItems: 'center',
    marginHorizontal: 16,
    marginBottom: 8,
    padding: 10,
    borderRadius: 14,
    borderWidth: 1,
    gap: 10,
    position: 'relative',
    overflow: 'hidden',
  },
  activeAccentBar: {
    position: 'absolute',
    left: 0,
    top: 0,
    bottom: 0,
    width: 4,
  },
  lineCardThumbContainer: {
    width: 68,
    height: 40,
    borderRadius: 6,
    overflow: 'hidden',
    position: 'relative',
  },
  lineCardThumb: {
    width: '100%',
    height: '100%',
  },
  lineCardThumbPlaceholder: {
    width: '100%',
    height: '100%',
    alignItems: 'center',
    justifyContent: 'center',
  },
  thumbEmptyText: {
    fontSize: 8,
    fontWeight: '600',
    marginTop: 1,
  },
  lineCardLockBadge: {
    position: 'absolute',
    top: 2,
    right: 2,
    backgroundColor: '#10B981',
    minWidth: 16,
    height: 16,
    borderRadius: 8,
    paddingHorizontal: 3,
    alignItems: 'center',
    justifyContent: 'center',
  },
  lineCardLockNumber: {
    color: '#FFF',
    fontSize: 9,
    fontWeight: '800',
  },
  lineCardMiddle: {
    flex: 1,
  },
  lineCardMetaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginBottom: 4,
    flexWrap: 'wrap',
  },
  lineNumBadge: {
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 4,
  },
  lineNumText: {
    fontSize: 11,
    fontWeight: '700',
  },
  boundStatusPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
    backgroundColor: 'rgba(16, 185, 129, 0.12)',
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 4,
  },
  lineBoundStatus: {
    fontSize: 10,
    color: '#10B981',
    fontWeight: '700',
  },
  unboundStatusPill: {
    backgroundColor: 'rgba(245, 158, 11, 0.12)',
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 4,
  },
  lineUnboundStatus: {
    fontSize: 10,
    fontWeight: '700',
  },
  cardUnbindBtn: {
    padding: 4,
  },
  lineText: {
    fontSize: 13,
    lineHeight: 18,
    fontWeight: '500',
  },
  emptyContainer: {
    alignItems: 'center',
    paddingVertical: 32,
    gap: 8,
  },
  emptyText: {
    fontSize: 13,
  },
  bottomSaveBar: {
    position: 'absolute',
    bottom: 0,
    left: 0,
    right: 0,
    paddingHorizontal: 16,
    paddingTop: 10,
    borderTopWidth: 1,
    elevation: 8,
    shadowColor: '#000',
    shadowOpacity: 0.25,
    shadowRadius: 8,
  },
  saveZipButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 13,
    borderRadius: 14,
  },
  saveZipButtonText: {
    fontSize: 13,
    fontWeight: '800',
    letterSpacing: 0.1,
  },
  exportModalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.7)',
    alignItems: 'center',
    justifyContent: 'center',
    padding: 24,
  },
  exportModalCard: {
    width: '100%',
    maxWidth: 320,
    padding: 24,
    borderRadius: 16,
    borderWidth: 1,
    alignItems: 'center',
  },
  exportModalTitle: {
    fontSize: 16,
    fontWeight: '700',
    marginBottom: 6,
  },
  exportModalSub: {
    fontSize: 13,
    textAlign: 'center',
  },
  /* Saved Projects Section Styles */
  savedProjectsSection: {
    marginTop: 18,
    marginBottom: 20,
  },
  savedProjectsHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 4,
    marginBottom: 10,
  },
  savedProjectsTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
  },
  savedProjectsTitle: {
    fontSize: 14,
    fontWeight: '700',
    letterSpacing: 0.2,
  },
  savedProjectsCountBadge: {
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 10,
  },
  savedProjectsCountText: {
    fontSize: 11,
    fontWeight: '700',
  },
  savedProjectCard: {
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 1,
    borderRadius: 12,
    padding: 10,
    marginBottom: 10,
    gap: 10,
  },
  savedProjectThumbWrapper: {
    width: 64,
    height: 48,
    borderRadius: 8,
    overflow: 'hidden',
  },
  savedProjectThumb: {
    width: '100%',
    height: '100%',
  },
  savedProjectThumbPlaceholder: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  savedProjectInfo: {
    flex: 1,
    justifyContent: 'center',
  },
  savedProjectName: {
    fontSize: 13,
    fontWeight: '700',
    marginBottom: 2,
  },
  savedProjectSubtitle: {
    fontSize: 11,
    marginBottom: 4,
  },
  savedProjectMetaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  savedProjectPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 4,
    borderWidth: 1,
  },
  savedProjectPillText: {
    fontSize: 10,
    fontWeight: '700',
  },
  savedProjectDate: {
    fontSize: 10,
  },
  savedProjectActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  savedProjectOpenBtn: {
    width: 32,
    height: 32,
    borderRadius: 8,
    alignItems: 'center',
    justifyContent: 'center',
  },
  savedProjectDeleteBtn: {
    width: 32,
    height: 32,
    borderRadius: 8,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
