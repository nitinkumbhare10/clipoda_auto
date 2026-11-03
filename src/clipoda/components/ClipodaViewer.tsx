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
  activeLineIndex: number;
  onSelectLine: (index: number) => void;
  colors: any;
  theme: 'dark' | 'light';
  videoName?: string;
  onResetProject?: () => void;
}

export const ClipodaViewer: React.FC<ViewerProps> = ({
  lines,
  activeLineIndex,
  onSelectLine,
  colors,
  onResetProject,
}) => {
  const currentLine = lines[activeLineIndex] || lines[0];
  const frames = currentLine?.frames || [];
  const [activeFrameInLine, setActiveFrameInLine] = useState(0);
  const [fullscreenImage, setFullscreenImage] = useState<string | null>(null);
  const [aspectRatio, setAspectRatio] = useState<number>(16 / 9);

  const flatListRef = useRef<FlatList<ClipodaFrame>>(null);
  const lastTapRef = useRef<number>(0);

  // Measure frame aspect ratio dynamically from extracted images
  useEffect(() => {
    if (frames.length > 0 && frames[0]?.uri) {
      Image.getSize(
        frames[0].uri,
        (w, h) => {
          if (w > 0 && h > 0) {
            setAspectRatio(w / h);
          }
        },
        () => {}
      );
    }
  }, [frames]);

  // When active line changes, reset shot index to 0 and scroll FlatList to start
  useEffect(() => {
    setActiveFrameInLine(0);
    if (flatListRef.current) {
      try {
        flatListRef.current.scrollToOffset({ offset: 0, animated: false });
      } catch {
        // ignore
      }
    }
  }, [activeLineIndex]);

  // Screen & dynamic canvas dimensions (adapt to 9:16 portrait, 16:9 landscape, etc.)
  const screenWidth = Dimensions.get('window').width;
  const screenHeight = Dimensions.get('window').height;
  const maxAvailableWidth = Math.min(screenWidth - 32, 440);
  const maxCanvasHeight = Math.round(screenHeight * 0.50);

  let canvasWidth = maxAvailableWidth;
  let canvasHeight = Math.round(canvasWidth / aspectRatio);

  if (canvasHeight > maxCanvasHeight) {
    canvasHeight = maxCanvasHeight;
    canvasWidth = Math.round(canvasHeight * aspectRatio);
  }

  // Navigate between subtitle lines directly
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

  const handleImageTap = (uri: string) => {
    const now = Date.now();
    if (now - lastTapRef.current < 300) {
      setFullscreenImage(uri);
    }
    lastTapRef.current = now;
  };

  if (!currentLine) {
    return null;
  }

  return (
    <View style={styles.container}>
      {/* 1. TOP: Subtitle Dialogue Card (Replaces the old 'new select' strip) */}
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
            <Ionicons name="chatbubble-ellipses-outline" size={14} color={colors.cyan} />
            <Text style={[styles.dialogueMetaText, { color: colors.cyan }]}>
              Line {activeLineIndex + 1} of {lines.length} • {currentLine.formattedStart} - {currentLine.formattedEnd}
            </Text>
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

        <Text style={[styles.dialogueText, { color: colors.text }]}>
          "{currentLine.text}"
        </Text>
      </View>

      {/* 2. MIDDLE: Dynamic Canvas with Native Google Photos Style Horizontal Swipe */}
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
          style={[
            styles.imageWrapper,
            {
              width: canvasWidth,
              height: canvasHeight,
              aspectRatio: aspectRatio,
            },
          ]}
        >
          {frames.length > 0 ? (
            <FlatList
              key={currentLine.id}
              ref={flatListRef}
              data={frames}
              keyExtractor={(item) => item.id}
              horizontal
              pagingEnabled
              showsHorizontalScrollIndicator={false}
              bounces={false}
              decelerationRate="fast"
              snapToInterval={canvasWidth}
              snapToAlignment="center"
              getItemLayout={(_, index) => ({
                length: canvasWidth,
                offset: canvasWidth * index,
                index,
              })}
              onMomentumScrollEnd={(ev) => {
                const offsetX = ev.nativeEvent.contentOffset.x;
                const newIndex = Math.round(offsetX / canvasWidth);
                if (newIndex >= 0 && newIndex < frames.length) {
                  setActiveFrameInLine(newIndex);
                }
              }}
              renderItem={({ item, index }) => (
                <TouchableOpacity
                  activeOpacity={1}
                  onPress={() => item.uri && handleImageTap(item.uri)}
                  style={{ width: canvasWidth, height: canvasHeight, position: 'relative' }}
                >
                  <Image
                    source={{ uri: item.uri }}
                    style={{ width: canvasWidth, height: canvasHeight }}
                    resizeMode={aspectRatio < 1 ? 'cover' : 'contain'}
                  />

                  {/* Overlay: Current Shot count for this line */}
                  <View style={styles.shotIndexOverlay}>
                    <Text style={styles.shotIndexOverlayText}>
                      Shot {index + 1} of {frames.length}
                    </Text>
                  </View>

                  {/* Overlay: Exact frame timestamp */}
                  <View style={styles.timestampOverlay}>
                    <Ionicons name="play-circle-outline" size={12} color="#ffffff" style={{ marginRight: 3 }} />
                    <Text style={styles.timestampOverlayText}>{item.formattedTime}</Text>
                  </View>
                </TouchableOpacity>
              )}
              style={{ width: canvasWidth, height: canvasHeight }}
            />
          ) : (
            <View style={[styles.placeholderBox, { width: canvasWidth, height: canvasHeight }]}>
              <Ionicons name="image-outline" size={36} color={colors.textMuted} />
              <Text style={[styles.placeholderText, { color: colors.textMuted }]}>
                No frames captured for this line
              </Text>
            </View>
          )}
        </View>

        {/* Subtle Shot Pagination Dots (if more than 1 shot in this line) */}
        {frames.length > 1 && (
          <View style={styles.dotIndicatorRow}>
            {frames.map((_, idx) => (
              <View
                key={idx}
                style={[
                  styles.dotIndicator,
                  {
                    backgroundColor: idx === activeFrameInLine ? colors.cyan : colors.inputBorder,
                    width: idx === activeFrameInLine ? 16 : 6,
                  },
                ]}
              />
            ))}
          </View>
        )}

        {/* 3. BOTTOM: Line Navigation (Next Line / Previous Line) */}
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
            onPress={handlePrevLine}
            disabled={isFirstLine}
            activeOpacity={0.7}
          >
            <Ionicons name="arrow-back" size={16} color={colors.text} />
            <Text style={[styles.lineNavBtnText, { color: colors.text }]}>Previous Line</Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={[
              styles.lineNavBtn,
              {
                backgroundColor: colors.btnPrimaryBg,
                borderColor: colors.btnPrimaryBg,
                opacity: isLastLine ? 0.35 : 1,
              },
            ]}
            onPress={handleNextLine}
            disabled={isLastLine}
            activeOpacity={0.7}
          >
            <Text style={[styles.lineNavBtnText, { color: colors.btnPrimaryText, fontWeight: '700' }]}>
              Next Line
            </Text>
            <Ionicons name="arrow-forward" size={16} color={colors.btnPrimaryText} />
          </TouchableOpacity>
        </View>
      </View>

      {/* Fullscreen Double-Tap View */}
      <Modal
        visible={!!fullscreenImage}
        transparent
        animationType="fade"
        onRequestClose={() => setFullscreenImage(null)}
      >
        <View style={styles.fullscreenModalOverlay}>
          <TouchableOpacity
            style={styles.fullscreenCloseBtn}
            onPress={() => setFullscreenImage(null)}
          >
            <Ionicons name="close-circle" size={36} color="#ffffff" />
          </TouchableOpacity>
          {fullscreenImage && (
            <Image
              source={{ uri: fullscreenImage }}
              style={styles.fullscreenImage}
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
    paddingBottom: 8,
  },
  dialogueBox: {
    borderRadius: 14,
    borderWidth: 1,
    paddingHorizontal: 14,
    paddingVertical: 12,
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
    gap: 6,
    flex: 1,
  },
  dialogueMetaText: {
    fontSize: 12,
    fontWeight: '700',
    fontVariant: ['tabular-nums'],
  },
  smallNewBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 6,
    borderWidth: 1,
  },
  smallNewBtnText: {
    fontSize: 11,
    fontWeight: '700',
  },
  dialogueText: {
    fontSize: 15,
    fontWeight: '600',
    lineHeight: 22,
  },
  canvasCard: {
    borderRadius: 16,
    borderWidth: 1,
    padding: 12,
    alignItems: 'center',
  },
  imageWrapper: {
    alignSelf: 'center',
    borderRadius: 12,
    overflow: 'hidden',
    backgroundColor: '#09090b',
    position: 'relative',
    borderWidth: 1,
    borderColor: '#27272a',
  },
  placeholderBox: {
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: '#18181b',
    gap: 8,
  },
  placeholderText: {
    fontSize: 12,
    fontWeight: '500',
  },
  shotIndexOverlay: {
    position: 'absolute',
    top: 8,
    left: 8,
    backgroundColor: 'rgba(0, 0, 0, 0.75)',
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 6,
  },
  shotIndexOverlayText: {
    color: '#ffffff',
    fontSize: 11,
    fontWeight: '700',
  },
  timestampOverlay: {
    position: 'absolute',
    top: 8,
    right: 8,
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: 'rgba(0, 0, 0, 0.75)',
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 6,
  },
  timestampOverlayText: {
    color: '#ffffff',
    fontSize: 11,
    fontWeight: '700',
    fontVariant: ['tabular-nums'],
  },
  dotIndicatorRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 10,
    gap: 4,
  },
  dotIndicator: {
    height: 5,
    borderRadius: 3,
  },
  lineNavRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    width: '100%',
    marginTop: 12,
    gap: 12,
  },
  lineNavBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 10,
    paddingHorizontal: 12,
    borderRadius: 10,
    borderWidth: 1,
    gap: 6,
  },
  lineNavBtnText: {
    fontSize: 13,
    fontWeight: '600',
  },
  fullscreenModalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.95)',
    justifyContent: 'center',
    alignItems: 'center',
  },
  fullscreenCloseBtn: {
    position: 'absolute',
    top: 48,
    right: 20,
    zIndex: 10,
  },
  fullscreenImage: {
    width: '100%',
    height: '100%',
  },
});
