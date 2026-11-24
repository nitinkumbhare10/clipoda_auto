import { Ionicons } from '@expo/vector-icons';
import React, { useMemo, useState } from 'react';
import {
  FlatList,
  Image,
  Modal,
  SafeAreaView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { SemanticMatchSuggestion } from '../services/semanticMatcher';
import { ClipodaFrame } from '../types';

interface SemanticReviewModalProps {
  visible: boolean;
  onClose: () => void;
  suggestions: SemanticMatchSuggestion[];
  onApplyMatches: (accepted: SemanticMatchSuggestion[]) => void;
  colors: any;
}

export const SemanticReviewModal: React.FC<SemanticReviewModalProps> = ({
  visible,
  onClose,
  suggestions,
  onApplyMatches,
  colors,
}) => {
  const [items, setItems] = useState<SemanticMatchSuggestion[]>([]);
  const [activeFilter, setActiveFilter] = useState<'all' | 'high' | 'medium' | 'low'>('all');

  // Synchronize internal state when suggestions change or modal opens
  React.useEffect(() => {
    if (visible && suggestions) {
      setItems([...suggestions]);
    }
  }, [visible, suggestions]);

  // Statistics
  const stats = useMemo(() => {
    let high = 0;
    let medium = 0;
    let low = 0;
    let accepted = 0;

    items.forEach((item) => {
      if (item.confidenceLevel === 'high') high++;
      else if (item.confidenceLevel === 'medium') medium++;
      else low++;

      if (item.accepted) accepted++;
    });

    return { total: items.length, high, medium, low, accepted };
  }, [items]);

  // Filtered view
  const filteredItems = useMemo(() => {
    if (activeFilter === 'high') return items.filter((i) => i.confidenceLevel === 'high');
    if (activeFilter === 'medium') return items.filter((i) => i.confidenceLevel === 'medium');
    if (activeFilter === 'low') return items.filter((i) => i.confidenceLevel === 'low');
    return items;
  }, [items, activeFilter]);

  // Toggle single item
  const handleToggleItem = (lineIndex: number) => {
    setItems((prev) =>
      prev.map((item) =>
        item.lineIndex === lineIndex ? { ...item, accepted: !item.accepted } : item
      )
    );
  };

  // Swap with alternative frame
  const handleSwapAlternative = (
    lineIndex: number,
    altFrame: ClipodaFrame,
    altConfidence: number
  ) => {
    setItems((prev) =>
      prev.map((item) => {
        if (item.lineIndex !== lineIndex) return item;

        const currentMain = item.suggestedFrame;
        const currentConf = item.confidence;

        const newAlternatives = item.alternatives
          .filter((a) => a.frame.id !== altFrame.id)
          .concat([{ frame: currentMain, percent: currentConf }]);

        let newLevel: 'high' | 'medium' | 'low' = 'high';
        if (altConfidence < 65) newLevel = 'low';
        else if (altConfidence < 85) newLevel = 'medium';

        return {
          ...item,
          suggestedFrame: altFrame,
          confidence: altConfidence,
          confidenceLevel: newLevel,
          alternatives: newAlternatives,
          accepted: true,
        };
      })
    );
  };

  // Batch actions
  const handleAcceptAllHigh = () => {
    setItems((prev) =>
      prev.map((item) => ({
        ...item,
        accepted: item.confidenceLevel === 'high',
      }))
    );
  };

  const handleAcceptAll = () => {
    setItems((prev) => prev.map((item) => ({ ...item, accepted: true })));
  };

  const handleClearAll = () => {
    setItems((prev) => prev.map((item) => ({ ...item, accepted: false })));
  };

  const handleConfirmApply = () => {
    const accepted = items.filter((i) => i.accepted);
    onApplyMatches(accepted);
    onClose();
  };

  return (
    <Modal visible={visible} animationType="slide" transparent={false} onRequestClose={onClose}>
      <SafeAreaView style={[styles.safeArea, { backgroundColor: colors.bg }]}>
        {/* Header */}
        <View style={[styles.header, { borderBottomColor: colors.cardBorder }]}>
          <View style={styles.headerLeft}>
            <View style={[styles.sparkleIconBox, { backgroundColor: colors.cyan + '20' }]}>
              <Ionicons name="sparkles" size={18} color={colors.cyan} />
            </View>
            <View>
              <Text style={[styles.headerTitle, { color: colors.text }]}>
                AI Semantic Auto-Match
              </Text>
              <Text style={[styles.headerSubtitle, { color: colors.textMuted }]}>
                Human-In-The-Loop Review & Approval
              </Text>
            </View>
          </View>

          <TouchableOpacity
            style={[styles.closeButton, { backgroundColor: colors.inputBg }]}
            onPress={onClose}
          >
            <Ionicons name="close" size={20} color={colors.text} />
          </TouchableOpacity>
        </View>

        {/* Filter Pills & Batch Controls */}
        <View style={[styles.controlsBar, { borderBottomColor: colors.cardBorder }]}>
          <View style={styles.filterRow}>
            <TouchableOpacity
              style={[
                styles.filterPill,
                activeFilter === 'all'
                  ? { backgroundColor: colors.cyan + '25', borderColor: colors.cyan }
                  : { backgroundColor: colors.inputBg, borderColor: colors.inputBorder },
              ]}
              onPress={() => setActiveFilter('all')}
            >
              <Text
                style={[
                  styles.filterPillText,
                  { color: activeFilter === 'all' ? colors.cyan : colors.textMuted },
                ]}
              >
                All ({stats.total})
              </Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={[
                styles.filterPill,
                activeFilter === 'high'
                  ? { backgroundColor: '#10B98125', borderColor: '#10B981' }
                  : { backgroundColor: colors.inputBg, borderColor: colors.inputBorder },
              ]}
              onPress={() => setActiveFilter('high')}
            >
              <Text
                style={[
                  styles.filterPillText,
                  { color: activeFilter === 'high' ? '#10B981' : colors.textMuted },
                ]}
              >
                🟢 High ({stats.high})
              </Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={[
                styles.filterPill,
                activeFilter === 'medium'
                  ? { backgroundColor: '#F59E0B25', borderColor: '#F59E0B' }
                  : { backgroundColor: colors.inputBg, borderColor: colors.inputBorder },
              ]}
              onPress={() => setActiveFilter('medium')}
            >
              <Text
                style={[
                  styles.filterPillText,
                  { color: activeFilter === 'medium' ? '#F59E0B' : colors.textMuted },
                ]}
              >
                🟡 Good ({stats.medium})
              </Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={[
                styles.filterPill,
                activeFilter === 'low'
                  ? { backgroundColor: '#EF444425', borderColor: '#EF4444' }
                  : { backgroundColor: colors.inputBg, borderColor: colors.inputBorder },
              ]}
              onPress={() => setActiveFilter('low')}
            >
              <Text
                style={[
                  styles.filterPillText,
                  { color: activeFilter === 'low' ? '#EF4444' : colors.textMuted },
                ]}
              >
                🔴 Review ({stats.low})
              </Text>
            </TouchableOpacity>
          </View>

          <View style={styles.batchActionsRow}>
            <TouchableOpacity
              style={[styles.batchBtn, { backgroundColor: '#10B98120', borderColor: '#10B98150' }]}
              onPress={handleAcceptAllHigh}
            >
              <Ionicons name="checkmark-circle" size={13} color="#10B981" />
              <Text style={[styles.batchBtnText, { color: '#10B981' }]}>
                Select High ({stats.high})
              </Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={[styles.batchBtn, { backgroundColor: colors.inputBg, borderColor: colors.inputBorder }]}
              onPress={handleAcceptAll}
            >
              <Text style={[styles.batchBtnText, { color: colors.text }]}>Select All</Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={[styles.batchBtn, { backgroundColor: colors.inputBg, borderColor: colors.inputBorder }]}
              onPress={handleClearAll}
            >
              <Text style={[styles.batchBtnText, { color: colors.textMuted }]}>Clear</Text>
            </TouchableOpacity>
          </View>
        </View>

        {/* Suggestion List */}
        <FlatList
          data={filteredItems}
          keyExtractor={(item) => String(item.lineIndex)}
          contentContainerStyle={styles.listContent}
          renderItem={({ item }) => {
            const isHigh = item.confidenceLevel === 'high';
            const isMed = item.confidenceLevel === 'medium';
            const confColor = isHigh ? '#10B981' : isMed ? '#F59E0B' : '#EF4444';

            return (
              <View
                style={[
                  styles.card,
                  {
                    backgroundColor: colors.card,
                    borderColor: item.accepted ? colors.cyan + '60' : colors.cardBorder,
                  },
                ]}
              >
                {/* Header row with checkbox, line number, confidence */}
                <View style={styles.cardHeaderRow}>
                  <TouchableOpacity
                    style={styles.checkboxTouch}
                    onPress={() => handleToggleItem(item.lineIndex)}
                  >
                    <Ionicons
                      name={item.accepted ? 'checkbox' : 'square-outline'}
                      size={20}
                      color={item.accepted ? colors.cyan : colors.textMuted}
                    />
                  </TouchableOpacity>

                  <View style={[styles.lineBadge, { backgroundColor: colors.cyan + '18' }]}>
                    <Text style={[styles.lineBadgeText, { color: colors.cyan }]}>
                      Line {item.lineIndex + 1}
                    </Text>
                  </View>

                  <Text style={[styles.timeText, { color: colors.textMuted }]}>
                    {item.formattedStart}
                  </Text>

                  <View style={[styles.confPill, { backgroundColor: confColor + '20', borderColor: confColor + '40' }]}>
                    <Text style={[styles.confPillText, { color: confColor }]}>
                      {item.confidence}% Match
                    </Text>
                  </View>
                </View>

                {/* Dialogue Text */}
                <Text style={[styles.dialogueText, { color: colors.text }]} numberOfLines={2}>
                  "{item.lineText}"
                </Text>

                {/* Primary Suggested Frame Preview */}
                <View style={styles.visualRow}>
                  <View style={styles.primaryBox}>
                    <Image
                      source={{ uri: item.suggestedFrame.uri }}
                      style={styles.primaryThumb}
                      resizeMode="cover"
                    />
                    <View style={styles.thumbTimeOverlay}>
                      <Text style={styles.thumbTimeText}>
                        Shot #{item.suggestedFrame.index + 1} • {item.suggestedFrame.formattedTime}
                      </Text>
                    </View>
                  </View>

                  {/* Alternatives (Tap to swap) */}
                  {item.alternatives && item.alternatives.length > 0 && (
                    <View style={styles.altContainer}>
                      <Text style={[styles.altTitle, { color: colors.textMuted }]}>
                        Tap to swap frame:
                      </Text>
                      <View style={styles.altRow}>
                        {item.alternatives.map((alt) => (
                          <TouchableOpacity
                            key={alt.frame.id}
                            style={styles.altThumbTouch}
                            onPress={() =>
                              handleSwapAlternative(item.lineIndex, alt.frame, alt.percent)
                            }
                          >
                            <Image
                              source={{ uri: alt.frame.uri }}
                              style={styles.altThumb}
                              resizeMode="cover"
                            />
                            <View style={styles.altBadge}>
                              <Text style={styles.altBadgeText}>{alt.percent}%</Text>
                            </View>
                          </TouchableOpacity>
                        ))}
                      </View>
                    </View>
                  )}
                </View>
              </View>
            );
          }}
        />

        {/* Footer */}
        <View style={[styles.footer, { backgroundColor: colors.card, borderTopColor: colors.cardBorder }]}>
          <Text style={[styles.footerInfo, { color: colors.textMuted }]}>
            <Text style={{ fontWeight: '800', color: colors.cyan }}>{stats.accepted}</Text> of{' '}
            {stats.total} lines selected
          </Text>

          <TouchableOpacity
            style={[
              styles.applyBtn,
              {
                backgroundColor: colors.cyan,
                opacity: stats.accepted === 0 ? 0.4 : 1,
              },
            ]}
            disabled={stats.accepted === 0}
            onPress={handleConfirmApply}
          >
            <Ionicons name="sparkles" size={15} color="#000" />
            <Text style={styles.applyBtnText}>Apply & Lock Selected ({stats.accepted})</Text>
          </TouchableOpacity>
        </View>
      </SafeAreaView>
    </Modal>
  );
};

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderBottomWidth: 1,
  },
  headerLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    flex: 1,
  },
  sparkleIconBox: {
    width: 34,
    height: 34,
    borderRadius: 8,
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerTitle: {
    fontSize: 15,
    fontWeight: '700',
  },
  headerSubtitle: {
    fontSize: 11,
  },
  closeButton: {
    width: 32,
    height: 32,
    borderRadius: 8,
    alignItems: 'center',
    justifyContent: 'center',
  },
  controlsBar: {
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderBottomWidth: 1,
    gap: 8,
  },
  filterRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    flexWrap: 'wrap',
  },
  filterPill: {
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 6,
    borderWidth: 1,
  },
  filterPillText: {
    fontSize: 11,
    fontWeight: '700',
  },
  batchActionsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  batchBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 6,
    borderWidth: 1,
  },
  batchBtnText: {
    fontSize: 11,
    fontWeight: '700',
  },
  listContent: {
    padding: 12,
    gap: 10,
  },
  card: {
    borderWidth: 1,
    borderRadius: 12,
    padding: 12,
  },
  cardHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginBottom: 6,
  },
  checkboxTouch: {
    padding: 2,
  },
  lineBadge: {
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 4,
  },
  lineBadgeText: {
    fontSize: 11,
    fontWeight: '700',
  },
  timeText: {
    fontSize: 11,
    flex: 1,
  },
  confPill: {
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 4,
    borderWidth: 1,
  },
  confPillText: {
    fontSize: 10,
    fontWeight: '800',
  },
  dialogueText: {
    fontSize: 13,
    fontWeight: '500',
    marginBottom: 10,
    lineHeight: 18,
  },
  visualRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  primaryBox: {
    width: 110,
    height: 64,
    borderRadius: 8,
    overflow: 'hidden',
    position: 'relative',
    backgroundColor: '#000',
  },
  primaryThumb: {
    width: '100%',
    height: '100%',
  },
  thumbTimeOverlay: {
    position: 'absolute',
    bottom: 2,
    left: 2,
    right: 2,
    backgroundColor: 'rgba(0,0,0,0.75)',
    borderRadius: 3,
    paddingHorizontal: 3,
  },
  thumbTimeText: {
    color: '#FFF',
    fontSize: 8,
    fontWeight: '600',
  },
  altContainer: {
    flex: 1,
  },
  altTitle: {
    fontSize: 10,
    marginBottom: 4,
  },
  altRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  altThumbTouch: {
    width: 54,
    height: 38,
    borderRadius: 6,
    overflow: 'hidden',
    position: 'relative',
    backgroundColor: '#000',
  },
  altThumb: {
    width: '100%',
    height: '100%',
  },
  altBadge: {
    position: 'absolute',
    bottom: 1,
    right: 1,
    backgroundColor: 'rgba(0,0,0,0.8)',
    borderRadius: 2,
    paddingHorizontal: 2,
  },
  altBadgeText: {
    color: '#FFF',
    fontSize: 7,
    fontWeight: '700',
  },
  footer: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderTopWidth: 1,
  },
  footerInfo: {
    fontSize: 12,
  },
  applyBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 8,
  },
  applyBtnText: {
    color: '#000',
    fontSize: 12,
    fontWeight: '800',
  },
});
