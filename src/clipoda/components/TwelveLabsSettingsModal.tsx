import { Ionicons } from '@expo/vector-icons';
import React, { useEffect, useState } from 'react';
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Linking,
  Modal,
  Platform,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { TwelveLabsService } from '../services/twelveLabsService';

interface ModalProps {
  visible: boolean;
  onClose: () => void;
  colors: any;
  onSaveSuccess?: (key: string) => void;
}

export const TwelveLabsSettingsModal: React.FC<ModalProps> = ({
  visible,
  onClose,
  colors,
  onSaveSuccess,
}) => {
  const [apiKey, setApiKey] = useState('');
  const [isTesting, setIsTesting] = useState(false);
  const [testResult, setTestResult] = useState<{ success: boolean; message: string } | null>(null);

  useEffect(() => {
    if (visible) {
      TwelveLabsService.getApiKey().then((k) => setApiKey(k || ''));
      setTestResult(null);
    }
  }, [visible]);

  const handleTestKey = async () => {
    if (!apiKey.trim()) {
      setTestResult({ success: false, message: 'Please enter an API Key first.' });
      return;
    }

    setIsTesting(true);
    setTestResult(null);

    const res = await TwelveLabsService.validateApiKey(apiKey.trim());
    setIsTesting(false);

    if (res.success) {
      setTestResult({
        success: true,
        message: 'Connection verified! Twelve Labs API is ready.',
      });
    } else {
      setTestResult({
        success: false,
        message: res.error || 'Failed to authenticate with Twelve Labs.',
      });
    }
  };

  const handleSave = async () => {
    await TwelveLabsService.setApiKey(apiKey.trim());
    if (onSaveSuccess) onSaveSuccess(apiKey.trim());
    onClose();
  };

  const handleClear = async () => {
    await TwelveLabsService.setApiKey('');
    setApiKey('');
    setTestResult(null);
  };

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        style={styles.overlay}
      >
        <View style={[styles.container, { backgroundColor: colors?.card || '#161b22' }]}>
          {/* Header */}
          <View style={styles.header}>
            <View style={styles.titleRow}>
              <View style={styles.iconCircle}>
                <Ionicons name="sparkles" size={18} color="#00e5ff" />
              </View>
              <View style={{ marginLeft: 10 }}>
                <Text style={[styles.title, { color: colors?.text || '#ffffff' }]}>
                  Twelve Labs AI
                </Text>
                <Text style={styles.subtitle}>Video Multimodal Foundation Model (Marengo 2.6)</Text>
              </View>
            </View>

            <TouchableOpacity onPress={onClose} style={styles.closeBtn}>
              <Ionicons name="close" size={22} color="#8b949e" />
            </TouchableOpacity>
          </View>

          {/* Description */}
          <View style={styles.infoBox}>
            <Text style={styles.infoTitle}>Deep Multimodal Video Search</Text>
            <Text style={styles.infoText}>
              Twelve Labs understands spoken lines, actions, characters, and emotions to pick the
              exact screenshot for every dialogue line.
            </Text>
            <TouchableOpacity
              onPress={() => Linking.openURL('https://playground.twelvelabs.io/dashboard/api-key')}
              style={styles.linkRow}
            >
              <Text style={styles.linkText}>Get your free API Key (10 hrs/mo free)</Text>
              <Ionicons name="open-outline" size={13} color="#58a6ff" />
            </TouchableOpacity>
          </View>

          {/* API Key Input */}
          <Text style={styles.inputLabel}>TWELVE LABS API KEY</Text>
          <View style={styles.inputContainer}>
            <Ionicons name="key-outline" size={16} color="#8b949e" style={{ marginRight: 8 }} />
            <TextInput
              style={[styles.input, { color: colors?.text || '#ffffff' }]}
              placeholder="tlk_live_xxxxxxxxxxxxxxxxxxxxxxxx"
              placeholderTextColor="#6e7681"
              secureTextEntry
              value={apiKey}
              onChangeText={(t) => {
                setApiKey(t);
                setTestResult(null);
              }}
              autoCapitalize="none"
              autoCorrect={false}
            />
          </View>

          {/* Test Result Message */}
          {testResult && (
            <View
              style={[
                styles.resultBox,
                {
                  backgroundColor: testResult.success
                    ? 'rgba(35, 134, 54, 0.15)'
                    : 'rgba(218, 54, 51, 0.15)',
                  borderColor: testResult.success ? '#3fb950' : '#f85149',
                },
              ]}
            >
              <Ionicons
                name={testResult.success ? 'checkmark-circle' : 'alert-circle'}
                size={16}
                color={testResult.success ? '#3fb950' : '#f85149'}
              />
              <Text
                style={[
                  styles.resultText,
                  { color: testResult.success ? '#3fb950' : '#f85149' },
                ]}
              >
                {testResult.message}
              </Text>
            </View>
          )}

          {/* Actions */}
          <View style={styles.buttonRow}>
            {apiKey ? (
              <TouchableOpacity onPress={handleClear} style={styles.clearBtn}>
                <Ionicons name="trash-outline" size={16} color="#f85149" />
              </TouchableOpacity>
            ) : (
              <View />
            )}

            <View style={styles.rightButtons}>
              <TouchableOpacity
                onPress={handleTestKey}
                disabled={isTesting || !apiKey.trim()}
                style={[styles.testBtn, { opacity: !apiKey.trim() ? 0.6 : 1 }]}
              >
                {isTesting ? (
                  <ActivityIndicator size="small" color="#c9d1d9" />
                ) : (
                  <>
                    <Ionicons name="shield-checkmark-outline" size={14} color="#c9d1d9" />
                    <Text style={styles.testBtnText}>Test Key</Text>
                  </>
                )}
              </TouchableOpacity>

              <TouchableOpacity onPress={handleSave} style={styles.saveBtn}>
                <Text style={styles.saveBtnText}>Save Key</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </KeyboardAvoidingView>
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
  infoBox: {
    backgroundColor: 'rgba(56, 189, 248, 0.08)',
    borderWidth: 1,
    borderColor: 'rgba(56, 189, 248, 0.25)',
    borderRadius: 10,
    padding: 12,
    marginBottom: 16,
  },
  infoTitle: {
    fontSize: 13,
    fontWeight: '700',
    color: '#38bdf8',
    marginBottom: 4,
  },
  infoText: {
    fontSize: 12,
    color: '#c9d1d9',
    lineHeight: 17,
    marginBottom: 8,
  },
  linkRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  linkText: {
    fontSize: 12,
    color: '#58a6ff',
    fontWeight: '600',
  },
  inputLabel: {
    fontSize: 11,
    fontWeight: '700',
    color: '#8b949e',
    marginBottom: 6,
    textTransform: 'uppercase',
  },
  inputContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#0d1117',
    borderWidth: 1,
    borderColor: '#30363d',
    borderRadius: 8,
    paddingHorizontal: 12,
    marginBottom: 12,
  },
  input: {
    flex: 1,
    fontSize: 13,
    paddingVertical: 10,
    fontFamily: Platform.OS === 'ios' ? 'Courier' : 'monospace',
  },
  resultBox: {
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 1,
    borderRadius: 8,
    padding: 10,
    marginBottom: 14,
    gap: 8,
  },
  resultText: {
    fontSize: 12,
    flex: 1,
  },
  buttonRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginTop: 8,
    paddingBottom: Platform.OS === 'ios' ? 20 : 8,
  },
  clearBtn: {
    padding: 8,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: 'rgba(248, 81, 73, 0.4)',
  },
  rightButtons: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  testBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#21262d',
    borderWidth: 1,
    borderColor: '#30363d',
    paddingVertical: 8,
    paddingHorizontal: 12,
    borderRadius: 8,
    gap: 6,
  },
  testBtnText: {
    fontSize: 12,
    fontWeight: '600',
    color: '#c9d1d9',
  },
  saveBtn: {
    backgroundColor: '#238636',
    paddingVertical: 9,
    paddingHorizontal: 16,
    borderRadius: 8,
  },
  saveBtnText: {
    fontSize: 13,
    fontWeight: '700',
    color: '#ffffff',
  },
});
