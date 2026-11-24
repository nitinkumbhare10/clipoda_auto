import { Ionicons } from '@expo/vector-icons';
import React, { useEffect, useState } from 'react';
import {
  Modal,
  Platform,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { TwelveLabsService } from '../services/twelveLabsService';

interface ModalProps {
  visible: boolean;
  onClose: () => void;
  colors: any;
  onSelectTwelveLabs: () => void;
  onSelectOffline: () => void;
  onOpenSettings: () => void;
}

export const AutoMatchChoiceModal: React.FC<ModalProps> = ({
  visible,
  onClose,
  colors,
  onSelectTwelveLabs,
  onSelectOffline,
  onOpenSettings,
}) => {
  const [hasApiKey, setHasApiKey] = useState(false);

  useEffect(() => {
    if (visible) {
      TwelveLabsService.getApiKey().then((k) => setHasApiKey(Boolean(k && k.trim().length > 0)));
    }
  }, [visible]);

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <View style={styles.overlay}>
        <View style={[styles.container, { backgroundColor: colors?.card || '#161b22' }]}>
          {/* Header */}
          <View style={styles.header}>
            <View style={styles.titleRow}>
              <View style={styles.iconCircle}>
                <Ionicons name="sparkles" size={18} color="#00e5ff" />
              </View>
              <View style={{ marginLeft: 10 }}>
                <Text style={[styles.title, { color: colors?.text || '#ffffff' }]}>
                  Choose Auto-Match Engine
                </Text>
                <Text style={styles.subtitle}>Smart semantic screenshot matching for lines</Text>
              </View>
            </View>

            <TouchableOpacity onPress={onClose} style={styles.closeBtn}>
              <Ionicons name="close" size={22} color="#8b949e" />
            </TouchableOpacity>
          </View>

          {/* Option 1: Twelve Labs Multimodal AI */}
          <TouchableOpacity
            style={styles.cardTwelveLabs}
            onPress={() => {
              if (hasApiKey) {
                onSelectTwelveLabs();
              } else {
                onOpenSettings();
              }
            }}
          >
            <View style={styles.cardTopRow}>
              <View style={styles.tagTwelveLabs}>
                <Text style={styles.tagTextTwelveLabs}>RECOMMENDED • HIGHEST ACCURACY</Text>
              </View>
              {hasApiKey ? (
                <View style={styles.statusRow}>
                  <Ionicons name="checkmark-circle" size={13} color="#3fb950" />
                  <Text style={styles.statusReady}>Key Ready</Text>
                </View>
              ) : (
                <View style={styles.statusRow}>
                  <Ionicons name="key-outline" size={13} color="#e3b341" />
                  <Text style={styles.statusSetup}>Setup Key (Free)</Text>
                </View>
              )}
            </View>

            <View style={styles.cardHeader}>
              <Ionicons name="hardware-chip-outline" size={18} color="#c084fc" />
              <Text style={styles.cardTitleTwelveLabs}>
                Twelve Labs Multimodal AI (Marengo 2.6)
              </Text>
            </View>

            <Text style={styles.cardDesc}>
              Deep video understanding foundation model. Understands actions, emotions, facial cues,
              and spoken dialogue context.
            </Text>

            <View style={styles.cardActionRow}>
              <Text style={styles.actionTextTwelveLabs}>
                {hasApiKey ? 'Start Twelve Labs Matching' : 'Configure API Key & Start'}
              </Text>
              <Ionicons name="chevron-forward" size={14} color="#c084fc" />
            </View>
          </TouchableOpacity>

          {/* Option 2: Offline Fast Match */}
          <TouchableOpacity style={styles.cardOffline} onPress={onSelectOffline}>
            <View style={styles.cardTopRow}>
              <View style={styles.tagOffline}>
                <Text style={styles.tagTextOffline}>INSTANT • 100% OFFLINE</Text>
              </View>
              <View style={styles.statusRow}>
                <Ionicons name="checkmark-circle" size={13} color="#3fb950" />
                <Text style={styles.statusReady}>Ready</Text>
              </View>
            </View>

            <View style={styles.cardHeader}>
              <Ionicons name="flash-outline" size={18} color="#38bdf8" />
              <Text style={styles.cardTitleOffline}>Offline Smart Matcher</Text>
            </View>

            <Text style={styles.cardDesc}>
              Uses dialogue rhythm sweet-spots, image luminance/variance heuristics, and keyword
              reaction detection locally on device.
            </Text>

            <View style={styles.cardActionRow}>
              <Text style={styles.actionTextOffline}>Start Offline Match</Text>
              <Ionicons name="chevron-forward" size={14} color="#38bdf8" />
            </View>
          </TouchableOpacity>
        </View>
      </View>
    </Modal>
  );
};

const styles = StyleSheet.create({
  overlay: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.75)',
    justifyContent: 'flex-end',
  },
  container: {
    borderTopLeftRadius: 20,
    borderTopRightRadius: 20,
    padding: 20,
    maxHeight: '90%',
    paddingBottom: Platform.OS === 'ios' ? 34 : 20,
  },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 16,
  },
  titleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    flex: 1,
  },
  iconCircle: {
    width: 34,
    height: 34,
    borderRadius: 8,
    backgroundColor: 'rgba(0, 229, 255, 0.15)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  title: {
    fontSize: 17,
    fontWeight: '700',
  },
  subtitle: {
    fontSize: 11,
    color: '#8b949e',
  },
  closeBtn: {
    padding: 4,
  },
  cardTwelveLabs: {
    backgroundColor: 'rgba(168, 85, 247, 0.08)',
    borderWidth: 1,
    borderColor: 'rgba(168, 85, 247, 0.4)',
    borderRadius: 14,
    padding: 14,
    marginBottom: 12,
  },
  cardOffline: {
    backgroundColor: '#0d1117',
    borderWidth: 1,
    borderColor: '#30363d',
    borderRadius: 14,
    padding: 14,
  },
  cardTopRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 8,
  },
  tagTwelveLabs: {
    backgroundColor: 'rgba(168, 85, 247, 0.2)',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: 'rgba(168, 85, 247, 0.3)',
  },
  tagTextTwelveLabs: {
    fontSize: 10,
    fontWeight: '700',
    color: '#c084fc',
  },
  tagOffline: {
    backgroundColor: 'rgba(56, 189, 248, 0.12)',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: 'rgba(56, 189, 248, 0.25)',
  },
  tagTextOffline: {
    fontSize: 10,
    fontWeight: '700',
    color: '#38bdf8',
  },
  statusRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  statusReady: {
    fontSize: 11,
    fontWeight: '600',
    color: '#3fb950',
  },
  statusSetup: {
    fontSize: 11,
    fontWeight: '600',
    color: '#e3b341',
  },
  cardHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginBottom: 4,
  },
  cardTitleTwelveLabs: {
    fontSize: 14.5,
    fontWeight: '700',
    color: '#f0f6fc',
    flex: 1,
  },
  cardTitleOffline: {
    fontSize: 14.5,
    fontWeight: '700',
    color: '#f0f6fc',
    flex: 1,
  },
  cardDesc: {
    fontSize: 12,
    color: '#8b949e',
    lineHeight: 16.5,
    marginBottom: 10,
  },
  cardActionRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  actionTextTwelveLabs: {
    fontSize: 12,
    fontWeight: '700',
    color: '#c084fc',
  },
  actionTextOffline: {
    fontSize: 12,
    fontWeight: '700',
    color: '#38bdf8',
  },
});
