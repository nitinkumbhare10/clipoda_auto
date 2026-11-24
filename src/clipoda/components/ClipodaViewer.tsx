import { Ionicons } from '@expo/vector-icons';
import React, { useEffect, useRef, useState } from 'react';
import {
  Dimensions,
  FlatList,
  Image,
  Modal,
  PanResponder,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { ClipodaFrame, SubtitleLine } from '../types';

interface ViewerProps {
  lines: SubtitleLine[];
  allFrames: ClipodaFrame[];
  activeLineIndex: number;
  onSelectLine: (index: number) => void;
  onBindFrameToLine: (lineIndex: number, frame: ClipodaFrame | null) => void;
  colors: any;
  theme: 'dark' | 'light';
  videoName?: string;
  onResetProject?: () => void;
  onSaveProject?: () => void;
  isSavingProject?: boolean;
  onStartAutoMatch?: () => void;
  isMatching?: boolean;
}

export const ClipodaViewer: React.FC<ViewerProps> = ({
  lines,
  allFrames,
  activeLineIndex,
  onSelectLine,
  onBindFrameToLine,
  colors,
  onResetProject,
  onSaveProject,
  isSavingProject,
  onStartAutoMatch,
  isMatching,
}) => {
  const currentLine = lines[activeLineIndex] || lines[0];

  // Currently previewed frame index in allFrames
  const [previewFrameIndex, setPreviewFrameIndex] = useState<number>(0);
  const [fullscreenImage, setFullscreenImage] = useState<string | null>(null);
  const [aspectRatio, setAspectRatio] = useState<number>(16 / 9);
  const [actionFeedback, setActionFeedback] = useState<string | null>(null);

  const filmstripRef = useRef<FlatList<ClipodaFrame>>(null);

  // When active line changes, sync preview canvas to line's bound frame or line's spoken timestamp
  useEffect(() => {
    if (currentLine?.boundFrame) {
      const idx = allFrames.findIndex((f) => f.id === currentLine.boundFrame?.id);
      if (idx !== -1) {
        setPreviewFrameIndex(idx);
        scrollToThumbnail(idx);
      }
    } else if (currentLine?.startTimeMs !== undefined && allFrames.length > 0) {
      // Conveniently preview closest frame to line without locking it
      const targetTime = currentLine.startTimeMs;
      let closestIdx = 0;
      let minDiff = Math.abs(allFrames[0].timeMs - targetTime);
      for (let i = 1; i < allFrames.length; i++) {
        const diff = Math.abs(allFrames[i].timeMs - targetTime);
        if (diff < minDiff) {
          minDiff = diff;
          closestIdx = i;
        }
      }
      setPreviewFrameIndex(closestIdx);
      scrollToThumbnail(closestIdx);
    }
  }, [activeLineIndex]);

  // Measure frame aspect ratio dynamically from the first image
  useEffect(() => {
    if (allFrames.length > 0 && allFrames[0]?.uri) {
      Image.getSize(
        allFrames[0].uri,
        (w, h) => {
          if (w > 0 && h > 0) {
            setAspectRatio(w / h);
          }
        },
        () => {}
      );
    }
  }, [allFrames]);

  const scrollToThumbnail = (index: number) => {
    if (filmstripRef.current && index >= 0 && index < allFrames.length) {
      try {
        filmstripRef.current.scrollToIndex({
          index,
          animated: true,
          viewPosition: 0.5,
        });
      } catch {
        // ignore if not yet rendered
      }
    }
  };

  const handleSelectFrame = (index: number) => {
    const safeIdx = Math.max(0, Math.min(allFrames.length - 1, index));
    setPreviewFrameIndex(safeIdx);
    scrollToThumbnail(safeIdx);
  };

  // Jump single or multi-frames
  const handlePrevFrame = () => handleSelectFrame(previewFrameIndex - 1);
  const handleNextFrame = () => handleSelectFrame(previewFrameIndex + 1);
  const handleJumpPrev5 = () => handleSelectFrame(previewFrameIndex - 5);
  const handleJumpNext5 = () => handleSelectFrame(previewFrameIndex + 5);

  // References for gesture handling to avoid stale closures
  const previewFrameIndexRef = useRef(previewFrameIndex);
  previewFrameIndexRef.current = previewFrameIndex;
  const allFramesCountRef = useRef(allFrames.length);
  allFramesCountRef.current = allFrames.length;
  const handleSelectFrameRef = useRef(handleSelectFrame);
  handleSelectFrameRef.current = handleSelectFrame;

  // Slide / swipe gesture handler to change screenshots by dragging on the image
  const panResponder = useRef(
    PanResponder.create({
      onStartShouldSetPanResponder: () => false,
      onMoveShouldSetPanResponder: (_, gestureState) => {
        // Only capture horizontal swipes (dx > 12px and clearly horizontal)
        return (
          Math.abs(gestureState.dx) > 12 &&
          Math.abs(gestureState.dx) > Math.abs(gestureState.dy) * 1.3
        );
      },
      onPanResponderRelease: (_, gestureState) => {
        if (gestureState.dx < -25) {
          // Slide left -> next screenshot
          const nextIdx = Math.min(allFramesCountRef.current - 1, previewFrameIndexRef.current + 1);
          handleSelectFrameRef.current(nextIdx);
        } else if (gestureState.dx > 25) {
          // Slide right -> prev screenshot
          const prevIdx = Math.max(0, previewFrameIndexRef.current - 1);
          handleSelectFrameRef.current(prevIdx);
        }
      },
    })
  ).current;

  // Jump canvas to this line's original timestamp (UX-6 / Tier 1)
  const handleJumpToLineTimestamp = () => {
    if (currentLine?.startTimeMs !== undefined && allFrames.length > 0) {
      const targetMs = currentLine.startTimeMs;
      let closestIdx = 0;
      let minDiff = Math.abs(allFrames[0].timeMs - targetMs);
      for (let i = 1; i < allFrames.length; i++) {
        const diff = Math.abs(allFrames[i].timeMs - targetMs);
        if (diff < minDiff) {
          minDiff = diff;
          closestIdx = i;
        }
      }
      handleSelectFrame(closestIdx);
      showFeedback(`Jumped to spoken time (${currentLine.formattedStart || '00:00'})`);
    }
  };

  const showFeedback = (msg: string) => {
    setActionFeedback(msg);
    setTimeout(() => {
      setActionFeedback(null);
    }, 1800);
  };

  const currentPreviewFrame = allFrames[previewFrameIndex] || allFrames[0];
  const isCurrentFrameBoundToActiveLine =
    currentLine?.boundFrame && currentLine.boundFrame.id === currentPreviewFrame?.id;

  const boundToOtherLine = lines.find(
    (l) => l.index !== activeLineIndex && l.boundFrame?.id === currentPreviewFrame?.id
  );

  const handleToggleBind = () => {
    if (!currentPreviewFrame) return;

    if (isCurrentFrameBoundToActiveLine) {
      // Unbind
      onBindFrameToLine(activeLineIndex, null);
      showFeedback(`Unlocked Line ${activeLineIndex + 1}`);
    } else {
      // Bind this frame to the active line!
      onBindFrameToLine(activeLineIndex, currentPreviewFrame);
      showFeedback(`✓ Locked Shot #${previewFrameIndex + 1} to Line ${activeLineIndex + 1}!`);

      // Smart auto-advance to next UNASSIGNED line (UX-3 / Tier 1)
      let nextUnassignedIndex = -1;
      for (let i = activeLineIndex + 1; i < lines.length; i++) {
        if (!lines[i].boundFrame) {
          nextUnassignedIndex = i;
          break;
        }
      }
      if (nextUnassignedIndex === -1) {
        // Check earlier lines if any were skipped
        for (let i = 0; i < activeLineIndex; i++) {
          if (!lines[i].boundFrame) {
            nextUnassignedIndex = i;
            break;
          }
        }
      }

      // If next unassigned line exists, jump to it; otherwise advance by 1
      const targetNext = nextUnassignedIndex !== -1 ? nextUnassignedIndex : activeLineIndex + 1;
      if (targetNext < lines.length) {
        setTimeout(() => {
          onSelectLine(targetNext);
        }, 220);
      }
    }
  };

  const isFirstLine = activeLineIndex === 0;
  const isLastLine = activeLineIndex === lines.length - 1;

  const handlePrevLine = () => {
    if (!isFirstLine) onSelectLine(activeLineIndex - 1);
  };

  const handleNextLine = () => {
    if (!isLastLine) onSelectLine(activeLineIndex + 1);
  };

  // Dimensions - Maximized canvas size
  const { width: screenWidth, height: screenHeight } = Dimensions.get('window');
  const maxAvailableWidth = screenWidth - 20;
  let canvasWidth = maxAvailableWidth;
  let canvasHeight = Math.round(canvasWidth / aspectRatio);

  // Maximum allowed canvas height: up to 52% of screen height (or up to 480px)
  const maxCanvasHeight = Math.min(Math.round(screenHeight * 0.52), 480);
  if (canvasHeight > maxCanvasHeight) {
    canvasHeight = maxCanvasHeight;
    canvasWidth = Math.round(canvasHeight * aspectRatio);
  }

  if (!currentLine || allFrames.length === 0) {
    return null;
  }

  return (
    <View style={styles.container}>
      {/* 1. Active Line Header Banner & Timestamp Jump Button */}
      <View
        style={[
          styles.dialogueBox,
          {
            backgroundColor: colors.card,
            borderColor: colors.cardBorder,
          },
        ]}
      >
        <View style={styles.dialogueHeader}>
          <View style={styles.headerLeft}>
            <View style={[styles.lineBadge, { backgroundColor: colors.cyan + '20', borderColor: colors.cyan + '40' }]}>
              <Text style={[styles.lineBadgeText, { color: colors.cyan }]}>
                Line {activeLineIndex + 1}/{lines.length}
              </Text>
            </View>

            {currentLine.boundFrame ? (
              <View style={[styles.boundTag, styles.boundTagLocked]}>
                <Ionicons name="checkmark-circle" size={13} color="#10B981" />
                <Text style={styles.boundTagTextLocked}>
                  Shot #{currentLine.boundFrame.index + 1}
                </Text>
              </View>
            ) : (
              <View style={[styles.boundTag, { backgroundColor: colors.inputBg, borderColor: colors.inputBorder }]}>
                <Ionicons name="ellipse-outline" size={11} color={colors.textMuted} />
                <Text style={[styles.boundTagTextUnassigned, { color: colors.textMuted }]}>Unassigned</Text>
              </View>
            )}
          </View>

          <View style={styles.headerRightActions}>
            {/* Quick jump to spoken timestamp button (UX-6) */}
            {currentLine.startTimeMs !== undefined && (
              <TouchableOpacity
                onPress={handleJumpToLineTimestamp}
                style={[styles.timeJumpBtn, { backgroundColor: colors.inputBg, borderColor: colors.inputBorder }]}
                activeOpacity={0.7}
                hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                accessibilityLabel="Jump to line spoken timestamp"
              >
                <Ionicons name="time-outline" size={12} color={colors.cyan} style={{ marginRight: 3 }} />
                <Text style={[styles.timeJumpBtnText, { color: colors.cyan }]}>
                  {currentLine.formattedStart || '00:00'}
                </Text>
              </TouchableOpacity>
            )}

            {onStartAutoMatch && (
              <TouchableOpacity
                onPress={onStartAutoMatch}
                style={[
                  styles.smallSaveBtn,
                  {
                    backgroundColor: colors.cyan + '20',
                    borderColor: colors.cyan + '50',
                  },
                ]}
                activeOpacity={0.7}
                disabled={isMatching}
                hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                accessibilityLabel="AI Semantic Auto-Match"
              >
                <Ionicons
                  name={isMatching ? 'sync-outline' : 'sparkles'}
                  size={12}
                  color={colors.cyan}
                  style={{ marginRight: 3 }}
                />
                <Text style={[styles.smallSaveBtnText, { color: colors.cyan }]}>
                  {isMatching ? 'Matching...' : 'Auto-Match'}
                </Text>
              </TouchableOpacity>
            )}

            {onSaveProject && (
              <TouchableOpacity
                onPress={onSaveProject}
                style={[
                  styles.smallSaveBtn,
                  {
                    backgroundColor: '#10B98120',
                    borderColor: '#10B98150',
                  },
                ]}
                activeOpacity={0.7}
                disabled={isSavingProject}
                hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                accessibilityLabel="Save Project Locally"
              >
                <Ionicons
                  name={isSavingProject ? 'sync-outline' : 'bookmark-outline'}
                  size={12}
                  color="#10B981"
                  style={{ marginRight: 3 }}
                />
                <Text style={[styles.smallSaveBtnText, { color: '#10B981' }]}>
                  {isSavingProject ? 'Saving...' : 'Save'}
                </Text>
              </TouchableOpacity>
            )}

            {onResetProject && (
              <TouchableOpacity
                onPress={onResetProject}
                style={[styles.smallNewBtn, { backgroundColor: colors.inputBg, borderColor: colors.inputBorder }]}
                activeOpacity={0.7}
                hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
              >
                <Ionicons name="refresh-outline" size={12} color={colors.textMuted} style={{ marginRight: 3 }} />
                <Text style={[styles.smallNewBtnText, { color: colors.textMuted }]}>New</Text>
              </TouchableOpacity>
            )}
          </View>
        </View>

        {/* Clean, readable subtitle dialogue text (UI-7) */}
        <Text style={[styles.dialogueText, { color: colors.text }]} numberOfLines={3}>
          "{currentLine.text}"
        </Text>
      </View>

      {/* 2. Top Canvas Preview (Slide/swipe gesture enabled, contain scaling) */}
      <View
        style={[
          styles.canvasCard,
          {
            backgroundColor: colors.card,
            borderColor: colors.cardBorder,
          },
        ]}
      >
        <View
          style={[styles.imageWrapper, { width: canvasWidth, height: canvasHeight }]}
          {...panResponder.panHandlers}
        >
          {currentPreviewFrame?.uri ? (
            <View style={StyleSheet.absoluteFill}>
              {/* resizeMode="contain" ensures letterbox without cropping edges (UI-1) */}
              <Image
                source={{ uri: currentPreviewFrame.uri }}
                style={styles.frameImage}
                resizeMode="contain"
              />

              {/* Shot Index & Time Overlay with Frosted Pill (UI-10) */}
              <View style={styles.overlayPillLeft}>
                <Ionicons name="film-outline" size={11} color="#FFF" style={{ marginRight: 4 }} />
                <Text style={styles.overlayText}>
                  {previewFrameIndex + 1}/{allFrames.length} • {currentPreviewFrame.formattedTime}
                </Text>
              </View>

              {/* Bound Status Overlay on Canvas */}
              {isCurrentFrameBoundToActiveLine && (
                <View style={[styles.overlayPillRight, styles.overlayPillBound]}>
                  <Ionicons name="checkmark-circle" size={12} color="#FFF" style={{ marginRight: 4 }} />
                  <Text style={styles.overlayTextBold}>Locked</Text>
                </View>
              )}

              {boundToOtherLine && !isCurrentFrameBoundToActiveLine && (
                <View style={[styles.overlayPillRight, styles.overlayPillOther]}>
                  <Ionicons name="lock-closed" size={11} color="#CBD5E1" style={{ marginRight: 4 }} />
                  <Text style={styles.overlayText}>Line {boundToOtherLine.index + 1}</Text>
                </View>
              )}

              {/* Instant action feedback pill (UX-5) */}
              {actionFeedback && (
                <View style={styles.feedbackToast}>
                  <Text style={styles.feedbackToastText}>{actionFeedback}</Text>
                </View>
              )}

              {/* Large Ergonomic Canvas Arrow Navigation (UI-11, UX-10) */}
              {previewFrameIndex > 0 && (
                <TouchableOpacity
                  style={[styles.canvasArrow, styles.canvasArrowLeft]}
                  onPress={handlePrevFrame}
                  activeOpacity={0.7}
                  hitSlop={{ top: 12, bottom: 12, left: 12, right: 12 }}
                >
                  <Ionicons name="chevron-back" size={22} color="#FFF" />
                </TouchableOpacity>
              )}

              {previewFrameIndex < allFrames.length - 1 && (
                <TouchableOpacity
                  style={[styles.canvasArrow, styles.canvasArrowRight]}
                  onPress={handleNextFrame}
                  activeOpacity={0.7}
                  hitSlop={{ top: 12, bottom: 12, left: 12, right: 12 }}
                >
                  <Ionicons name="chevron-forward" size={22} color="#FFF" />
                </TouchableOpacity>
              )}

              {/* Fullscreen peek button */}
              <TouchableOpacity
                style={styles.fullscreenBtn}
                onPress={() => setFullscreenImage(currentPreviewFrame.uri)}
                activeOpacity={0.8}
                hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
              >
                <Ionicons name="expand" size={15} color="#FFF" />
              </TouchableOpacity>
            </View>
          ) : (
            <View style={styles.placeholderContainer}>
              <Ionicons name="image-outline" size={36} color={colors.textMuted} />
              <Text style={[styles.placeholderText, { color: colors.textMuted }]}>
                Loading...
              </Text>
            </View>
          )}
        </View>

        {/* Quick Multi-Frame Jump Controls */}
        <View style={styles.quickJumpRow}>
          <TouchableOpacity
            style={[styles.quickJumpBtn, { backgroundColor: colors.inputBg, borderColor: colors.inputBorder }]}
            onPress={handleJumpPrev5}
            disabled={previewFrameIndex <= 0}
            activeOpacity={0.7}
          >
            <Ionicons name="play-back" size={12} color={previewFrameIndex <= 0 ? colors.textMuted + '50' : colors.cyan} />
            <Text style={[styles.quickJumpText, { color: previewFrameIndex <= 0 ? colors.textMuted + '50' : colors.text }]}>-5</Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={[styles.quickJumpBtn, { backgroundColor: colors.inputBg, borderColor: colors.inputBorder }]}
            onPress={handleJumpNext5}
            disabled={previewFrameIndex >= allFrames.length - 1}
            activeOpacity={0.7}
          >
            <Text style={[styles.quickJumpText, { color: previewFrameIndex >= allFrames.length - 1 ? colors.textMuted + '50' : colors.text }]}>+5</Text>
            <Ionicons name="play-forward" size={12} color={previewFrameIndex >= allFrames.length - 1 ? colors.textMuted + '50' : colors.cyan} />
          </TouchableOpacity>
        </View>

        {/* 3. Horizontal Filmstrip of ALL Video Screenshots with Centering (UI-5, UX-9) */}
        <View style={styles.filmstripContainer}>
          <FlatList
            ref={filmstripRef}
            data={allFrames}
            horizontal
            showsHorizontalScrollIndicator={false}
            keyExtractor={(item) => item.id}
            initialNumToRender={10}
            maxToRenderPerBatch={15}
            getItemLayout={(_, index) => ({
              length: 68,
              offset: 68 * index,
              index,
            })}
            contentContainerStyle={{ paddingHorizontal: 4 }}
            renderItem={({ item, index }) => {
              const isSelected = index === previewFrameIndex;
              const boundLine = lines.find((l) => l.boundFrame?.id === item.id);
              const isBoundToCurrent = currentLine?.boundFrame?.id === item.id;

              return (
                <TouchableOpacity
                  style={[
                    styles.thumbnailItem,
                    {
                      borderColor: isSelected
                        ? colors.cyan
                        : isBoundToCurrent
                        ? '#10B981'
                        : boundLine
                        ? 'rgba(0, 223, 216, 0.55)'
                        : colors.cardBorder,
                      backgroundColor: colors.inputBg,
                      transform: [{ scale: isSelected ? 1.05 : 1 }],
                    },
                  ]}
                  onPress={() => handleSelectFrame(index)}
                  activeOpacity={0.8}
                  hitSlop={{ top: 6, bottom: 6, left: 4, right: 4 }}
                >
                  <Image source={{ uri: item.uri }} style={styles.thumbnailImage} resizeMode="cover" />

                  {/* Line Number Badge on Locked Screenshots (Issue #6) */}
                  {boundLine && (
                    <View
                      style={[
                        styles.thumbLineBadge,
                        {
                          backgroundColor: boundLine.index === activeLineIndex ? '#10B981' : colors.cyan,
                        },
                      ]}
                    >
                      <Text
                        style={[
                          styles.thumbLineBadgeText,
                          { color: boundLine.index === activeLineIndex ? '#FFF' : '#000' },
                        ]}
                      >
                        {boundLine.index + 1}
                      </Text>
                    </View>
                  )}

                  <View style={styles.thumbTimeBadge}>
                    <Text style={styles.thumbTimeText}>{item.formattedTime}</Text>
                  </View>
                </TouchableOpacity>
              );
            }}
          />
        </View>

        {/* 4. Action Bar: High-Contrast BIND / LOCK TO ACTIVE LINE */}
        <View style={styles.bindActionBar}>
          <TouchableOpacity
            style={[
              styles.bindButton,
              isCurrentFrameBoundToActiveLine
                ? styles.bindButtonLocked
                : [styles.bindButtonPrimary, { backgroundColor: colors.cyan, borderColor: colors.cyan }],
            ]}
            onPress={handleToggleBind}
            activeOpacity={0.85}
          >
            <Ionicons
              name={isCurrentFrameBoundToActiveLine ? 'checkmark-circle' : 'lock-closed'}
              size={19}
              color={isCurrentFrameBoundToActiveLine ? '#FFF' : '#000'}
              style={{ marginRight: 8 }}
            />
            <Text
              style={[
                styles.bindButtonText,
                { color: isCurrentFrameBoundToActiveLine ? '#FFF' : '#000' },
              ]}
            >
              {isCurrentFrameBoundToActiveLine
                ? '✓ Locked (Tap to Unlock)'
                : 'Lock Screenshot'}
            </Text>
          </TouchableOpacity>
        </View>

        {/* 5. Line Switch Navigation Bar (Prev Line / Next Line) */}
        <View style={styles.lineNavRow}>
          <TouchableOpacity
            style={[
              styles.lineNavBtn,
              {
                backgroundColor: colors.inputBg,
                borderColor: colors.inputBorder,
                opacity: isFirstLine ? 0.35 : 1,
              },
            ]}
            disabled={isFirstLine}
            onPress={handlePrevLine}
            activeOpacity={0.7}
          >
            <Ionicons name="arrow-back" size={14} color={colors.text} style={{ marginRight: 6 }} />
            <Text style={[styles.lineNavBtnText, { color: colors.text }]}>Prev Line</Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={[
              styles.lineNavBtn,
              {
                backgroundColor: colors.inputBg,
                borderColor: colors.inputBorder,
                opacity: isLastLine ? 0.35 : 1,
              },
            ]}
            disabled={isLastLine}
            onPress={handleNextLine}
            activeOpacity={0.7}
          >
            <Text style={[styles.lineNavBtnText, { color: colors.text }]}>Next Line</Text>
            <Ionicons name="arrow-forward" size={14} color={colors.text} style={{ marginLeft: 6 }} />
          </TouchableOpacity>
        </View>
      </View>

      {/* Fullscreen Modal (UI-15) */}
      <Modal visible={!!fullscreenImage} transparent animationType="fade" onRequestClose={() => setFullscreenImage(null)}>
        <View style={styles.fullscreenModal}>
          <View style={styles.fullscreenTopBar}>
            <Text style={styles.fullscreenTitle}>
              Shot {previewFrameIndex + 1} • {currentPreviewFrame?.formattedTime}
            </Text>
            <TouchableOpacity
              style={styles.fullscreenCloseBtn}
              onPress={() => setFullscreenImage(null)}
              hitSlop={{ top: 12, bottom: 12, left: 12, right: 12 }}
            >
              <Ionicons name="close" size={26} color="#FFF" />
            </TouchableOpacity>
          </View>

          {fullscreenImage && (
            <Image
              source={{ uri: fullscreenImage }}
              style={styles.fullscreenModalImage}
              resizeMode="contain"
            />
          )}

          <View style={styles.fullscreenBottomBar}>
            <Text style={styles.fullscreenSubText} numberOfLines={2}>
              Line {activeLineIndex + 1}: "{currentLine.text}"
            </Text>
          </View>
        </View>
      </Modal>
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    paddingHorizontal: 8,
    paddingTop: 4,
    paddingBottom: 4,
  },
  dialogueBox: {
    borderWidth: 1,
    borderRadius: 12,
    padding: 10,
    marginBottom: 8,
  },
  dialogueHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 8,
  },
  headerLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    flexWrap: 'wrap',
    flex: 1,
  },
  headerRightActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  lineBadge: {
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 6,
    borderWidth: 1,
  },
  lineBadgeText: {
    fontSize: 12,
    fontWeight: '700',
  },
  boundTag: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 6,
    borderWidth: 1,
  },
  boundTagLocked: {
    backgroundColor: 'rgba(16, 185, 129, 0.15)',
    borderColor: 'rgba(16, 185, 129, 0.3)',
  },
  boundTagTextLocked: {
    fontSize: 11,
    fontWeight: '600',
    color: '#10B981',
  },
  boundTagTextUnassigned: {
    fontSize: 11,
    fontWeight: '600',
  },
  timeJumpBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 6,
    borderWidth: 1,
  },
  timeJumpBtnText: {
    fontSize: 11,
    fontWeight: '700',
  },
  smallNewBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 6,
    borderWidth: 1,
  },
  smallNewBtnText: {
    fontSize: 11,
    fontWeight: '600',
  },
  smallSaveBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 6,
    borderWidth: 1,
  },
  smallSaveBtnText: {
    fontSize: 11,
    fontWeight: '700',
  },
  dialogueText: {
    fontSize: 15,
    fontWeight: '500',
    lineHeight: 22,
  },
  canvasCard: {
    borderWidth: 1,
    borderRadius: 14,
    padding: 6,
    alignItems: 'center',
    marginBottom: 8,
  },
  imageWrapper: {
    borderRadius: 12,
    overflow: 'hidden',
    backgroundColor: '#050505',
    position: 'relative',
    alignItems: 'center',
    justifyContent: 'center',
  },
  frameImage: {
    width: '100%',
    height: '100%',
  },
  overlayPillLeft: {
    position: 'absolute',
    top: 8,
    left: 8,
    backgroundColor: 'rgba(0, 0, 0, 0.72)',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.15)',
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 6,
    flexDirection: 'row',
    alignItems: 'center',
  },
  overlayPillRight: {
    position: 'absolute',
    top: 8,
    right: 8,
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 6,
    borderWidth: 1,
  },
  overlayPillBound: {
    backgroundColor: 'rgba(16, 185, 129, 0.92)',
    borderColor: 'rgba(255, 255, 255, 0.25)',
  },
  overlayPillOther: {
    backgroundColor: 'rgba(15, 23, 42, 0.85)',
    borderColor: 'rgba(255, 255, 255, 0.15)',
  },
  overlayText: {
    color: '#FFF',
    fontSize: 11,
    fontWeight: '500',
  },
  overlayTextBold: {
    color: '#FFF',
    fontSize: 11,
    fontWeight: '700',
  },
  feedbackToast: {
    position: 'absolute',
    bottom: 12,
    alignSelf: 'center',
    backgroundColor: 'rgba(16, 185, 129, 0.95)',
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 20,
    shadowColor: '#000',
    shadowOpacity: 0.3,
    shadowRadius: 5,
    elevation: 4,
  },
  feedbackToastText: {
    color: '#FFF',
    fontSize: 12,
    fontWeight: '700',
  },
  canvasArrow: {
    position: 'absolute',
    top: '38%',
    backgroundColor: 'rgba(0, 0, 0, 0.65)',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.2)',
    width: 38,
    height: 38,
    borderRadius: 19,
    alignItems: 'center',
    justifyContent: 'center',
  },
  canvasArrowLeft: {
    left: 8,
  },
  canvasArrowRight: {
    right: 8,
  },
  fullscreenBtn: {
    position: 'absolute',
    bottom: 8,
    right: 8,
    backgroundColor: 'rgba(0, 0, 0, 0.7)',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.15)',
    width: 30,
    height: 30,
    borderRadius: 15,
    alignItems: 'center',
    justifyContent: 'center',
  },
  placeholderContainer: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  placeholderText: {
    fontSize: 13,
    marginTop: 6,
  },
  quickJumpRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    width: '100%',
    marginTop: 10,
    marginBottom: 6,
  },
  quickJumpBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 6,
    borderWidth: 1,
    gap: 4,
  },
  quickJumpText: {
    fontSize: 11,
    fontWeight: '600',
  },
  quickJumpCenterText: {
    fontSize: 11,
    fontWeight: '600',
    textTransform: 'uppercase',
    letterSpacing: 0.5,
  },
  filmstripContainer: {
    width: '100%',
    paddingVertical: 4,
  },
  thumbnailItem: {
    width: 60,
    height: 60,
    borderRadius: 8,
    borderWidth: 2,
    overflow: 'hidden',
    marginRight: 8,
    position: 'relative',
    alignItems: 'center',
    justifyContent: 'center',
  },
  thumbnailImage: {
    width: '100%',
    height: '100%',
  },
  thumbLineBadge: {
    position: 'absolute',
    top: 2,
    right: 2,
    minWidth: 16,
    height: 16,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: '#FFF',
    paddingHorizontal: 3,
    alignItems: 'center',
    justifyContent: 'center',
  },
  thumbLineBadgeText: {
    fontSize: 9,
    fontWeight: '800',
  },
  thumbTimeBadge: {
    position: 'absolute',
    bottom: 1,
    left: 2,
    right: 2,
    backgroundColor: 'rgba(0, 0, 0, 0.75)',
    borderRadius: 3,
    paddingVertical: 1,
    alignItems: 'center',
  },
  thumbTimeText: {
    fontSize: 8,
    fontWeight: '700',
    color: '#FFF',
  },
  bindActionBar: {
    width: '100%',
    marginTop: 12,
  },
  bindButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 13,
    paddingHorizontal: 16,
    borderRadius: 12,
    borderWidth: 1,
    shadowColor: '#000',
    shadowOpacity: 0.25,
    shadowRadius: 5,
    elevation: 3,
  },
  bindButtonPrimary: {},
  bindButtonLocked: {
    backgroundColor: '#10B981',
    borderColor: '#059669',
  },
  bindButtonText: {
    fontSize: 14,
    fontWeight: '800',
    letterSpacing: 0.2,
  },
  lineNavRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    width: '100%',
    marginTop: 10,
    gap: 10,
  },
  lineNavBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 9,
    borderRadius: 10,
    borderWidth: 1,
  },
  lineNavBtnText: {
    fontSize: 12,
    fontWeight: '600',
  },
  fullscreenModal: {
    flex: 1,
    backgroundColor: '#000',
    justifyContent: 'space-between',
  },
  fullscreenTopBar: {
    paddingTop: 48,
    paddingHorizontal: 20,
    paddingBottom: 12,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    backgroundColor: 'rgba(0,0,0,0.6)',
  },
  fullscreenTitle: {
    color: '#FFF',
    fontSize: 14,
    fontWeight: '600',
  },
  fullscreenCloseBtn: {
    padding: 6,
  },
  fullscreenModalImage: {
    width: '100%',
    height: '75%',
  },
  fullscreenBottomBar: {
    padding: 20,
    backgroundColor: 'rgba(0,0,0,0.7)',
  },
  fullscreenSubText: {
    color: '#CBD5E1',
    fontSize: 14,
    lineHeight: 20,
    textAlign: 'center',
  },
});
