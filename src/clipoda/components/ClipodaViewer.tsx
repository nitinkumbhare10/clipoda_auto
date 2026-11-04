import { Ionicons } from '@expo/vector-icons';
import React, { useEffect, useRef, useState } from 'react';
import {
  Dimensions,
  FlatList,
  Image,
  Modal,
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
}

export const ClipodaViewer: React.FC<ViewerProps> = ({
  lines,
  allFrames,
  activeLineIndex,
  onSelectLine,
  onBindFrameToLine,
  colors,
  onResetProject,
}) => {
  const currentLine = lines[activeLineIndex] || lines[0];

  // Currently previewed frame index in allFrames
  const [previewFrameIndex, setPreviewFrameIndex] = useState<number>(0);
  const [fullscreenImage, setFullscreenImage] = useState<string | null>(null);
  const [aspectRatio, setAspectRatio] = useState<number>(16 / 9);

  const filmstripRef = useRef<FlatList<ClipodaFrame>>(null);
  const lastTapRef = useRef<number>(0);

  // When active line changes, sync the preview canvas to the line's bound frame (if any)
  useEffect(() => {
    if (currentLine?.boundFrame) {
      const idx = allFrames.findIndex((f) => f.id === currentLine.boundFrame?.id);
      if (idx !== -1) {
        setPreviewFrameIndex(idx);
        scrollToThumbnail(idx);
      }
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
    setPreviewFrameIndex(index);
    scrollToThumbnail(index);
  };

  const handlePrevFrame = () => {
    if (previewFrameIndex > 0) {
      handleSelectFrame(previewFrameIndex - 1);
    }
  };

  const handleNextFrame = () => {
    if (previewFrameIndex < allFrames.length - 1) {
      handleSelectFrame(previewFrameIndex + 1);
    }
  };

  const currentPreviewFrame = allFrames[previewFrameIndex] || allFrames[0];
  const isCurrentFrameBoundToActiveLine =
    currentLine?.boundFrame && currentLine.boundFrame.id === currentPreviewFrame?.id;

  // Check if current preview frame is bound to another line
  const boundToOtherLine = lines.find(
    (l) => l.index !== activeLineIndex && l.boundFrame?.id === currentPreviewFrame?.id
  );

  const handleToggleBind = () => {
    if (!currentPreviewFrame) return;

    if (isCurrentFrameBoundToActiveLine) {
      // Unbind
      onBindFrameToLine(activeLineIndex, null);
    } else {
      // Bind this frame to the active line!
      onBindFrameToLine(activeLineIndex, currentPreviewFrame);

      // Auto-advance to the next line to enable quick "next next karke bind karte jao" workflow!
      if (activeLineIndex < lines.length - 1) {
        setTimeout(() => {
          onSelectLine(activeLineIndex + 1);
        }, 150);
      }
    }
  };

  const isFirstLine = activeLineIndex === 0;
  const isLastLine = activeLineIndex === lines.length - 1;

  const handlePrevLine = () => {
    if (!isFirstLine) {
      onSelectLine(activeLineIndex - 1);
    }
  };

  const handleNextLine = () => {
    if (!isLastLine) {
      onSelectLine(activeLineIndex + 1);
    }
  };

  const handleImageDoubleTap = (uri: string) => {
    const now = Date.now();
    if (now - lastTapRef.current < 300) {
      setFullscreenImage(uri);
    }
    lastTapRef.current = now;
  };

  const screenWidth = Dimensions.get('window').width;
  const maxAvailableWidth = Math.min(screenWidth - 32, 440);
  let canvasWidth = maxAvailableWidth;
  let canvasHeight = Math.round(canvasWidth / aspectRatio);

  if (canvasHeight > 300) {
    canvasHeight = 300;
    canvasWidth = Math.round(canvasHeight * aspectRatio);
  }

  if (!currentLine || allFrames.length === 0) {
    return null;
  }

  return (
    <View style={styles.container}>
      {/* 1. Active Line Header Banner */}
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
            <View style={[styles.lineBadge, { backgroundColor: colors.cyan + '20' }]}>
              <Text style={[styles.lineBadgeText, { color: colors.cyan }]}>
                Line {activeLineIndex + 1} of {lines.length}
              </Text>
            </View>

            {currentLine.boundFrame ? (
              <View style={[styles.boundTag, { backgroundColor: '#10B98120' }]}>
                <Ionicons name="lock-closed" size={11} color="#10B981" />
                <Text style={styles.boundTagText}>Locked (Shot #{currentLine.boundFrame.index + 1})</Text>
              </View>
            ) : (
              <View style={[styles.boundTag, { backgroundColor: colors.inputBg }]}>
                <Ionicons name="lock-open-outline" size={11} color={colors.textMuted} />
                <Text style={[styles.boundTagText, { color: colors.textMuted }]}>Unassigned</Text>
              </View>
            )}
          </View>

          {onResetProject && (
            <TouchableOpacity
              onPress={onResetProject}
              style={[styles.smallNewBtn, { backgroundColor: colors.inputBg, borderColor: colors.inputBorder }]}
              activeOpacity={0.7}
            >
              <Ionicons name="refresh-outline" size={12} color={colors.cyan} style={{ marginRight: 3 }} />
              <Text style={[styles.smallNewBtnText, { color: colors.cyan }]}>New</Text>
            </TouchableOpacity>
          )}
        </View>

        <Text style={[styles.dialogueText, { color: colors.text }]} numberOfLines={2}>
          "{currentLine.text}"
        </Text>
      </View>

      {/* 2. Top Canvas Preview (Shows Currently Selected Video Screenshot) */}
      <View
        style={[
          styles.canvasCard,
          {
            backgroundColor: colors.card,
            borderColor: colors.cardBorder,
          },
        ]}
      >
        <View style={[styles.imageWrapper, { width: canvasWidth, height: canvasHeight }]}>
          {currentPreviewFrame?.uri ? (
            <TouchableOpacity
              activeOpacity={0.95}
              onPress={() => handleImageDoubleTap(currentPreviewFrame.uri)}
              style={StyleSheet.absoluteFill}
            >
              <Image
                source={{ uri: currentPreviewFrame.uri }}
                style={styles.frameImage}
                resizeMode="cover"
              />

              {/* Shot Index & Time Overlay */}
              <View style={styles.overlayPillLeft}>
                <Text style={styles.overlayText}>
                  Shot {previewFrameIndex + 1} / {allFrames.length} • {currentPreviewFrame.formattedTime}
                </Text>
              </View>

              {/* Bound Status Overlay on Canvas */}
              {isCurrentFrameBoundToActiveLine && (
                <View style={[styles.overlayPillRight, { backgroundColor: '#10B981DD' }]}>
                  <Ionicons name="checkmark-circle" size={12} color="#FFF" style={{ marginRight: 4 }} />
                  <Text style={styles.overlayTextBold}>Bound to Line {activeLineIndex + 1}</Text>
                </View>
              )}

              {boundToOtherLine && !isCurrentFrameBoundToActiveLine && (
                <View style={[styles.overlayPillRight, { backgroundColor: 'rgba(0,0,0,0.7)' }]}>
                  <Text style={styles.overlayText}>Also on Line {boundToOtherLine.index + 1}</Text>
                </View>
              )}

              {/* Canvas Arrow Navigation */}
              {previewFrameIndex > 0 && (
                <TouchableOpacity
                  style={[styles.canvasArrow, styles.canvasArrowLeft]}
                  onPress={handlePrevFrame}
                  activeOpacity={0.7}
                >
                  <Ionicons name="chevron-back" size={20} color="#FFF" />
                </TouchableOpacity>
              )}

              {previewFrameIndex < allFrames.length - 1 && (
                <TouchableOpacity
                  style={[styles.canvasArrow, styles.canvasArrowRight]}
                  onPress={handleNextFrame}
                  activeOpacity={0.7}
                >
                  <Ionicons name="chevron-forward" size={20} color="#FFF" />
                </TouchableOpacity>
              )}

              {/* Fullscreen peek button */}
              <TouchableOpacity
                style={styles.fullscreenBtn}
                onPress={() => setFullscreenImage(currentPreviewFrame.uri)}
                activeOpacity={0.8}
              >
                <Ionicons name="expand" size={14} color="#FFF" />
              </TouchableOpacity>
            </TouchableOpacity>
          ) : (
            <View style={styles.placeholderContainer}>
              <Ionicons name="image-outline" size={36} color={colors.textMuted} />
              <Text style={[styles.placeholderText, { color: colors.textMuted }]}>
                Loading screenshot...
              </Text>
            </View>
          )}
        </View>

        {/* 3. Horizontal Filmstrip of ALL Video Screenshots */}
        <View style={styles.filmstripContainer}>
          <Text style={[styles.filmstripLabel, { color: colors.textMuted }]}>
            All Extracted Video Frames ({allFrames.length}):
          </Text>
          <FlatList
            ref={filmstripRef}
            data={allFrames}
            horizontal
            showsHorizontalScrollIndicator={false}
            keyExtractor={(item) => item.id}
            initialNumToRender={10}
            maxToRenderPerBatch={15}
            getItemLayout={(_, index) => ({
              length: 64,
              offset: 64 * index,
              index,
            })}
            renderItem={({ item, index }) => {
              const isSelected = index === previewFrameIndex;
              const isBoundToCurrent = currentLine?.boundFrame?.id === item.id;
              const isBoundToAny = lines.some((l) => l.boundFrame?.id === item.id);

              return (
                <TouchableOpacity
                  style={[
                    styles.thumbnailItem,
                    {
                      borderColor: isSelected
                        ? colors.cyan
                        : isBoundToCurrent
                        ? '#10B981'
                        : isBoundToAny
                        ? colors.cyan + '60'
                        : colors.cardBorder,
                      backgroundColor: colors.inputBg,
                    },
                  ]}
                  onPress={() => handleSelectFrame(index)}
                  activeOpacity={0.8}
                >
                  <Image source={{ uri: item.uri }} style={styles.thumbnailImage} />
                  {isBoundToCurrent && (
                    <View style={styles.thumbCheckCircle}>
                      <Ionicons name="checkmark" size={10} color="#FFF" />
                    </View>
                  )}
                  {isBoundToAny && !isBoundToCurrent && (
                    <View style={[styles.thumbCheckCircle, { backgroundColor: colors.cyan }]}>
                      <Ionicons name="lock-closed" size={8} color="#000" />
                    </View>
                  )}
                  <Text style={styles.thumbnailTimeText}>{item.formattedTime}</Text>
                </TouchableOpacity>
              );
            }}
          />
        </View>

        {/* 4. Action Bar: BIND / LOCK TO ACTIVE LINE */}
        <View style={styles.bindActionBar}>
          <TouchableOpacity
            style={[
              styles.bindButton,
              isCurrentFrameBoundToActiveLine
                ? { backgroundColor: '#10B981', borderColor: '#10B981' }
                : { backgroundColor: colors.cyan, borderColor: colors.cyan },
            ]}
            onPress={handleToggleBind}
            activeOpacity={0.85}
          >
            <Ionicons
              name={isCurrentFrameBoundToActiveLine ? 'checkmark-circle' : 'lock-closed'}
              size={18}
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
                ? `✓ Locked to Line ${activeLineIndex + 1} (Tap to Unbind)`
                : `Lock Shot #${previewFrameIndex + 1} with Line ${activeLineIndex + 1} ➔`}
            </Text>
          </TouchableOpacity>
        </View>

        {/* 5. Line Switch Navigation Bar (Previous Line / Next Line) */}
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
            <Ionicons name="arrow-back" size={15} color={colors.text} style={{ marginRight: 6 }} />
            <Text style={[styles.lineNavBtnText, { color: colors.text }]}>Previous Line</Text>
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
            <Ionicons name="arrow-forward" size={15} color={colors.text} style={{ marginLeft: 6 }} />
          </TouchableOpacity>
        </View>
      </View>

      {/* Fullscreen Double-Tap Image Modal */}
      <Modal visible={!!fullscreenImage} transparent animationType="fade">
        <View style={styles.fullscreenModal}>
          <TouchableOpacity
            style={styles.fullscreenCloseBtn}
            onPress={() => setFullscreenImage(null)}
          >
            <Ionicons name="close-circle" size={36} color="#FFF" />
          </TouchableOpacity>

          {fullscreenImage && (
            <Image
              source={{ uri: fullscreenImage }}
              style={styles.fullscreenModalImage}
              resizeMode="contain"
            />
          )}
        </View>
      </Modal>
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    paddingHorizontal: 16,
    paddingTop: 8,
    paddingBottom: 4,
  },
  dialogueBox: {
    borderWidth: 1,
    borderRadius: 14,
    padding: 12,
    marginBottom: 10,
  },
  dialogueHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 6,
  },
  headerLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  lineBadge: {
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 6,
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
  },
  boundTagText: {
    fontSize: 11,
    fontWeight: '600',
    color: '#10B981',
  },
  smallNewBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 9,
    paddingVertical: 4,
    borderRadius: 6,
    borderWidth: 1,
  },
  smallNewBtnText: {
    fontSize: 11,
    fontWeight: '600',
  },
  dialogueText: {
    fontSize: 14,
    fontWeight: '500',
    lineHeight: 20,
    fontStyle: 'italic',
  },
  canvasCard: {
    borderWidth: 1,
    borderRadius: 16,
    padding: 12,
    alignItems: 'center',
    marginBottom: 12,
  },
  imageWrapper: {
    borderRadius: 12,
    overflow: 'hidden',
    backgroundColor: '#000',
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
    backgroundColor: 'rgba(0, 0, 0, 0.75)',
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 6,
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
  canvasArrow: {
    position: 'absolute',
    top: '40%',
    backgroundColor: 'rgba(0, 0, 0, 0.65)',
    width: 32,
    height: 32,
    borderRadius: 16,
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
    width: 28,
    height: 28,
    borderRadius: 14,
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
  filmstripContainer: {
    width: '100%',
    marginTop: 12,
  },
  filmstripLabel: {
    fontSize: 11,
    fontWeight: '600',
    marginBottom: 6,
    textTransform: 'uppercase',
    letterSpacing: 0.5,
  },
  thumbnailItem: {
    width: 56,
    height: 56,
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
  thumbCheckCircle: {
    position: 'absolute',
    top: 2,
    right: 2,
    backgroundColor: '#10B981',
    width: 14,
    height: 14,
    borderRadius: 7,
    alignItems: 'center',
    justifyContent: 'center',
  },
  thumbnailTimeText: {
    position: 'absolute',
    bottom: 1,
    fontSize: 8,
    fontWeight: '700',
    color: '#FFF',
    backgroundColor: 'rgba(0,0,0,0.7)',
    paddingHorizontal: 2,
    borderRadius: 2,
  },
  bindActionBar: {
    width: '100%',
    marginTop: 14,
  },
  bindButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 12,
    paddingHorizontal: 16,
    borderRadius: 12,
    borderWidth: 1,
  },
  bindButtonText: {
    fontSize: 14,
    fontWeight: '700',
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
    alignItems: 'center',
    justifyContent: 'center',
  },
  fullscreenCloseBtn: {
    position: 'absolute',
    top: 48,
    right: 24,
    zIndex: 10,
  },
  fullscreenModalImage: {
    width: '100%',
    height: '100%',
  },
});
