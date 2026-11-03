import { Ionicons } from '@expo/vector-icons';
import * as DocumentPicker from 'expo-document-picker';
import * as FileSystem from 'expo-file-system';
import * as ImagePicker from 'expo-image-picker';
import * as Notifications from 'expo-notifications';
import React, { useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  FlatList,
  Keyboard,
  SafeAreaView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { ClipodaViewer } from '../components/ClipodaViewer';
import { PasteSubtitlesModal } from '../components/PasteSubtitlesModal';
import { VideoFrameExtractor } from '../services/clipodaService';
import { ClipodaProject } from '../types';

export interface ClipodaToolProps {
  onExit?: () => void;
  theme: 'dark' | 'light';
  colors: any;
}

export const ClipodaTool: React.FC<ClipodaToolProps> = ({ onExit, theme, colors }) => {
  // Video selection state
  const [videoUri, setVideoUri] = useState<string | null>(null);
  const [videoName, setVideoName] = useState<string>('');
  const [videoDurationMs, setVideoDurationMs] = useState<number>(0);

  // Subtitle selection state
  const [subtitleContent, setSubtitleContent] = useState<string>('');
  const [subtitleFileName, setSubtitleFileName] = useState<string>('');
  const [pasteModalVisible, setPasteModalVisible] = useState<boolean>(false);

  // Rate stepper (shots per second, default 2, range 1 to 5)
  const [fps, setFps] = useState<number>(2);

  // Processing state
  const [isProcessing, setIsProcessing] = useState<boolean>(false);
  const [processProgress, setProcessProgress] = useState<{
    currentLine: number;
    totalLines: number;
    percent: number;
  } | null>(null);

  // Active loaded project
  const [project, setProject] = useState<ClipodaProject | null>(null);
  const [activeLineIndex, setActiveLineIndex] = useState<number>(0);
  const [searchQuery, setSearchQuery] = useState<string>('');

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

        // On Android, ImagePicker gives a content:// URI that fails or locks on time > 0 seeking.
        // Copy to app cache so MediaMetadataRetriever can seek to every millisecond accurately.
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

  // 2. Pick VTT / SRT file from device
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
          Alert.alert('Empty File', 'The subtitle file is empty.');
          return;
        }

        setSubtitleContent(content);
        setSubtitleFileName(file.name);
        setProject(null);
      }
    } catch (err: any) {
      Alert.alert('File Error', err.message || 'Could not read subtitle file.');
    }
  };

  // 3. Process video + subtitles with accurate timestamp frame extraction
  const handleStartProcessing = async () => {
    if (!videoUri) {
      Alert.alert('No Video', 'Please select a video file.');
      return;
    }

    if (!subtitleContent.trim()) {
      Alert.alert('No Subtitles', 'Please select or paste subtitles.');
      return;
    }

    // Request notification permission for silent status bar progress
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
    setProcessProgress({ currentLine: 0, totalLines: 0, percent: 0 });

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
    } catch (err: any) {
      Alert.alert('Notice', err.message || 'Failed to extract video screenshots.');
    } finally {
      setIsProcessing(false);
      setProcessProgress(null);
    }
  };

  // Filter lines by search
  const filteredLines = useMemo(() => {
    if (!project) return [];
    if (!searchQuery.trim()) return project.lines;
    const q = searchQuery.toLowerCase().trim();
    return project.lines.filter(
      (l) => l.text.toLowerCase().includes(q) || l.formattedStart.includes(q)
    );
  }, [project, searchQuery]);

  const handleResetProject = () => {
    Alert.alert('New Project', 'Load another video and subtitle file?', [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Load New',
        onPress: () => {
          setProject(null);
          setVideoUri(null);
          setSubtitleContent('');
          setSubtitleFileName('');
        },
      },
    ]);
  };

  return (
    <SafeAreaView style={[styles.container, { backgroundColor: colors.bg }]}>


      <FlatList
        data={filteredLines}
        keyExtractor={(item) => item.id}
        keyboardShouldPersistTaps="handled"
        ListHeaderComponent={
          <View>
            {/* Minimal Input Selection (When no project loaded) */}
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
                    {videoUri ? videoName : 'Select Video'}
                  </Text>
                  {videoUri && <Ionicons name="checkmark-circle" size={18} color={colors.cyan} />}
                </TouchableOpacity>

                {/* 2. Subtitle Selection */}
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
                      {subtitleFileName || (subtitleContent ? 'Subtitles Loaded' : 'Select Subtitles')}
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

                {/* 3. Rate Stepper (+ / - symbol, no verbose text) */}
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
                    <Text style={[styles.stepperLabelText, { color: colors.text }]}>Rate</Text>
                  </View>

                  <View style={styles.stepperControls}>
                    <TouchableOpacity
                      style={[
                        styles.stepBtn,
                        {
                          backgroundColor: colors.card,
                          borderColor: colors.cardBorder,
                          opacity: fps <= 1 ? 0.35 : 1,
                        },
                      ]}
                      disabled={fps <= 1}
                      onPress={() => setFps((prev) => Math.max(1, prev - 1))}
                      activeOpacity={0.7}
                    >
                      <Ionicons name="remove" size={18} color={colors.text} />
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
                          opacity: fps >= 5 ? 0.35 : 1,
                        },
                      ]}
                      disabled={fps >= 5}
                      onPress={() => setFps((prev) => Math.min(5, prev + 1))}
                      activeOpacity={0.7}
                    >
                      <Ionicons name="add" size={18} color={colors.text} />
                    </TouchableOpacity>
                  </View>
                </View>

                {/* Live Progress Bar (foreground + background notification) */}
                {isProcessing && processProgress && (
                  <View style={[styles.progressBox, { backgroundColor: colors.cyan + '15' }]}>
                    <ActivityIndicator size="small" color={colors.cyan} style={{ marginRight: 10 }} />
                    <View style={{ flex: 1 }}>
                      <Text style={[styles.progressText, { color: colors.cyan }]}>
                        Extracting ({processProgress.percent}%)
                      </Text>
                      <Text style={[styles.progressSubText, { color: colors.textMuted }]}>
                        Line {processProgress.currentLine} of {processProgress.totalLines}
                      </Text>
                    </View>
                  </View>
                )}

                {/* Action Button: Extract */}
                <TouchableOpacity
                  style={[
                    styles.startBtn,
                    {
                      backgroundColor: colors.btnPrimaryBg,
                      opacity: videoUri && subtitleContent && !isProcessing ? 1 : 0.5,
                    },
                  ]}
                  onPress={handleStartProcessing}
                  disabled={!videoUri || !subtitleContent || isProcessing}
                  activeOpacity={0.8}
                >
                  {isProcessing ? (
                    <ActivityIndicator size="small" color={colors.btnPrimaryText} style={{ marginRight: 8 }} />
                  ) : (
                    <Ionicons name="sparkles" size={18} color={colors.btnPrimaryText} style={{ marginRight: 8 }} />
                  )}
                  <Text style={[styles.startBtnText, { color: colors.btnPrimaryText }]}>
                    {isProcessing ? 'Extracting...' : 'Extract'}
                  </Text>
                </TouchableOpacity>
              </View>
            )}

            {/* When Project is Loaded: Show Interactive Viewer */}
            {project && (
              <>
                <ClipodaViewer
                  lines={project.lines}
                  activeLineIndex={activeLineIndex}
                  onSelectLine={(idx) => setActiveLineIndex(idx)}
                  colors={colors}
                  theme={theme}
                  videoName={project.videoName}
                  onResetProject={handleResetProject}
                />

                {/* Search Bar & Subtitle Lines List Header */}
                <View style={styles.listSectionHeader}>
                  <View style={styles.listHeaderRow}>
                    <Text style={[styles.listTitle, { color: colors.text }]}>
                      Lines ({filteredLines.length})
                    </Text>
                  </View>

                  <View
                    style={[
                      styles.searchBar,
                      {
                        backgroundColor: colors.inputBg,
                        borderColor: colors.inputBorder,
                      },
                    ]}
                  >
                    <Ionicons name="search-outline" size={16} color={colors.textMuted} style={{ marginRight: 6 }} />
                    <TextInput
                      style={[styles.searchInput, { color: colors.text }]}
                      placeholder="Search subtitle or timestamp..."
                      placeholderTextColor={colors.textMuted}
                      value={searchQuery}
                      onChangeText={setSearchQuery}
                    />
                    {searchQuery.length > 0 && (
                      <TouchableOpacity onPress={() => setSearchQuery('')}>
                        <Ionicons name="close-circle" size={16} color={colors.textMuted} />
                      </TouchableOpacity>
                    )}
                  </View>
                </View>
              </>
            )}
          </View>
        }
        renderItem={({ item }) => {
          const isSelected = activeLineIndex === item.index;
          return (
            <TouchableOpacity
              onPress={() => setActiveLineIndex(item.index)}
              activeOpacity={0.7}
              style={[
                styles.lineCardItem,
                {
                  backgroundColor: isSelected ? colors.cyan + '15' : colors.card,
                  borderColor: isSelected ? colors.cyan : colors.cardBorder,
                  borderWidth: isSelected ? 1.5 : 1,
                },
              ]}
            >
              <View style={styles.lineCardTop}>
                <View style={[styles.lineNumBadge, { backgroundColor: isSelected ? colors.cyan : colors.inputBg }]}>
                  <Text
                    style={[
                      styles.lineNumText,
                      { color: isSelected ? '#000000' : colors.textMuted },
                    ]}
                  >
                    #{item.index + 1}
                  </Text>
                </View>

                <View style={styles.lineTimeRow}>
                  <Ionicons name="time-outline" size={12} color={colors.cyan} style={{ marginRight: 3 }} />
                  <Text style={[styles.lineTimeText, { color: colors.cyan }]}>
                    {item.formattedStart} - {item.formattedEnd}
                  </Text>
                </View>

                <View style={[styles.shotsCountBadge, { backgroundColor: colors.cyan + '18', borderColor: colors.cyan + '30', borderWidth: 1 }]}>
                  <Ionicons name="camera-outline" size={11} color={colors.cyan} style={{ marginRight: 3 }} />
                  <Text style={[styles.shotsCountText, { color: colors.cyan, fontWeight: '700' }]}>
                    {item.frames.length} {item.frames.length === 1 ? 'shot' : 'shots'}
                  </Text>
                </View>
              </View>

              <Text
                style={[
                  styles.lineCardText,
                  { color: isSelected ? colors.text : colors.textMuted },
                ]}
                numberOfLines={2}
              >
                "{item.text}"
              </Text>
            </TouchableOpacity>
          );
        }}
        contentContainerStyle={{ paddingBottom: 40 }}
      />

      {/* Paste Subtitles Modal */}
      <PasteSubtitlesModal
        visible={pasteModalVisible}
        onClose={() => setPasteModalVisible(false)}
        onSubmit={(text) => {
          setSubtitleContent(text);
          setSubtitleFileName('Custom Pasted Subtitles');
          setProject(null);
        }}
        colors={colors}
        theme={theme}
      />
    </SafeAreaView>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  projectTopBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingVertical: 10,
    borderBottomWidth: 1,
  },
  projectTopTitle: {
    fontSize: 14,
    fontWeight: '700',
  },
  projectTopMeta: {
    fontSize: 11,
    marginTop: 1,
  },
  newProjectBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 8,
    borderWidth: 1,
    gap: 4,
  },
  newProjectText: {
    fontSize: 12,
    fontWeight: '600',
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
    borderRadius: 12,
    borderWidth: 1,
    paddingHorizontal: 14,
    paddingVertical: 12,
    gap: 10,
  },
  minimalPickerText: {
    fontSize: 13,
    fontWeight: '600',
  },
  subtitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  minimalPasteBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 14,
    paddingVertical: 12,
    borderRadius: 12,
    borderWidth: 1,
    gap: 4,
  },
  minimalPasteText: {
    fontSize: 12,
    fontWeight: '600',
  },
  stepperContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderRadius: 12,
    borderWidth: 1,
    paddingHorizontal: 14,
    paddingVertical: 8,
  },
  stepperLabelRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  stepperLabelText: {
    fontSize: 13,
    fontWeight: '600',
  },
  stepperControls: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  stepBtn: {
    width: 34,
    height: 34,
    borderRadius: 8,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  stepValueBadge: {
    flexDirection: 'row',
    alignItems: 'baseline',
    gap: 2,
    minWidth: 42,
    justifyContent: 'center',
  },
  stepValueNumber: {
    fontSize: 16,
    fontWeight: '800',
    fontVariant: ['tabular-nums'],
  },
  stepValueUnit: {
    fontSize: 11,
    fontWeight: '600',
  },
  progressBox: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 12,
    borderRadius: 10,
  },
  progressText: {
    fontSize: 12,
    fontWeight: '700',
  },
  progressSubText: {
    fontSize: 11,
    marginTop: 2,
  },
  startBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 13,
    borderRadius: 12,
  },
  startBtnText: {
    fontSize: 14,
    fontWeight: '700',
  },
  listSectionHeader: {
    paddingHorizontal: 16,
    marginTop: 8,
    marginBottom: 10,
  },
  listHeaderRow: {
    marginBottom: 6,
  },
  listTitle: {
    fontSize: 14,
    fontWeight: '700',
  },
  searchBar: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 10,
    borderWidth: 1,
  },
  searchInput: {
    flex: 1,
    fontSize: 13,
    paddingVertical: 0,
  },
  lineCardItem: {
    marginHorizontal: 16,
    marginBottom: 8,
    borderRadius: 12,
    padding: 12,
  },
  lineCardTop: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 6,
    gap: 8,
  },
  lineNumBadge: {
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 4,
  },
  lineNumText: {
    fontSize: 10,
    fontWeight: '700',
  },
  lineTimeRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  lineTimeText: {
    fontSize: 11,
    fontWeight: '700',
    fontVariant: ['tabular-nums'],
  },
  shotsCountBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 4,
    marginLeft: 'auto',
  },
  shotsCountText: {
    fontSize: 10,
    fontWeight: '600',
  },
  lineCardText: {
    fontSize: 13,
    lineHeight: 18,
    fontWeight: '500',
  },
});
