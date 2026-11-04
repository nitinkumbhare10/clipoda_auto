import { Ionicons } from '@expo/vector-icons';
import React, { useState } from 'react';
import {
  KeyboardAvoidingView,
  Modal,
  Platform,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';

interface ModalProps {
  visible: boolean;
  onClose: () => void;
  onSubmit: (text: string) => void;
  colors: any;
  theme: 'dark' | 'light';
}

export const PasteSubtitlesModal: React.FC<ModalProps> = ({
  visible,
  onClose,
  onSubmit,
  colors,
}) => {
  const [text, setText] = useState('');

  const sampleSRT = `1
00:00:01,000 --> 00:00:04,500
Welcome to this video tutorial!

2
00:00:05,000 --> 00:00:08,200
Today we are checking out Clipoda screenshots and subtitles.

3
00:00:08,500 --> 00:00:12,000
Every second generates high quality frame captures automatically!`;

  const sampleTXT = `Line 1: Welcome to Clipoda video screenshot tool!

Line 2: Each line separated by a newline gap is automatically captured.

Line 3: Select and lock your favorite screenshot for each line, then save as sequential ZIP!`;

  const handleSubmit = () => {
    if (!text.trim()) return;
    onSubmit(text.trim());
    setText('');
    onClose();
  };

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        style={styles.overlay}
      >
        <View
          style={[
            styles.card,
            {
              backgroundColor: colors.card,
              borderColor: colors.cardBorder,
            },
          ]}
        >
          <View style={styles.header}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
              <View style={[styles.iconCircle, { backgroundColor: colors.cyan + '20' }]}>
                <Ionicons name="document-text-outline" size={18} color={colors.cyan} />
              </View>
              <Text style={[styles.title, { color: colors.text }]}>Paste Subtitles / Script</Text>
            </View>
            <TouchableOpacity onPress={onClose} style={styles.closeBtn}>
              <Ionicons name="close" size={20} color={colors.textMuted} />
            </TouchableOpacity>
          </View>

          <Text style={[styles.subtitle, { color: colors.textMuted }]}>
            Paste SRT, WebVTT, or plain TXT script (each dialogue separated by a newline gap).
          </Text>

          <View style={styles.sampleButtonGroup}>
            <TouchableOpacity
              onPress={() => setText(sampleSRT)}
              style={[styles.sampleBtn, { backgroundColor: colors.inputBg, borderColor: colors.inputBorder }]}
            >
              <Ionicons name="sparkles-outline" size={13} color={colors.cyan} />
              <Text style={[styles.sampleBtnText, { color: colors.cyan }]}>Fill Sample SRT</Text>
            </TouchableOpacity>

            <TouchableOpacity
              onPress={() => setText(sampleTXT)}
              style={[styles.sampleBtn, { backgroundColor: colors.inputBg, borderColor: colors.inputBorder }]}
            >
              <Ionicons name="code-working-outline" size={13} color={colors.cyan} />
              <Text style={[styles.sampleBtnText, { color: colors.cyan }]}>Fill Sample TXT</Text>
            </TouchableOpacity>
          </View>

          <TextInput
            style={[
              styles.input,
              {
                backgroundColor: colors.inputBg,
                borderColor: colors.inputBorder,
                color: colors.text,
              },
            ]}
            placeholder="Paste SRT/VTT format or plain TXT lines:&#10;&#10;Line 1: First line text...&#10;&#10;Line 2: Second line text..."
            placeholderTextColor={colors.textMuted}
            multiline
            numberOfLines={8}
            textAlignVertical="top"
            value={text}
            onChangeText={setText}
          />

          <View style={styles.actionsRow}>
            <TouchableOpacity
              onPress={onClose}
              style={[styles.btn, { backgroundColor: colors.inputBg, borderColor: colors.inputBorder, borderWidth: 1 }]}
            >
              <Text style={[styles.btnText, { color: colors.text }]}>Cancel</Text>
            </TouchableOpacity>

            <TouchableOpacity
              onPress={handleSubmit}
              disabled={!text.trim()}
              style={[
                styles.btn,
                {
                  backgroundColor: colors.btnPrimaryBg,
                  opacity: text.trim() ? 1 : 0.5,
                },
              ]}
            >
              <Text style={[styles.btnText, { color: colors.btnPrimaryText, fontWeight: '700' }]}>
                Use Text
              </Text>
            </TouchableOpacity>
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
    justifyContent: 'center',
    alignItems: 'center',
    padding: 16,
  },
  card: {
    width: '100%',
    maxWidth: 500,
    borderRadius: 16,
    borderWidth: 1,
    padding: 18,
  },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 8,
  },
  iconCircle: {
    width: 32,
    height: 32,
    borderRadius: 8,
    alignItems: 'center',
    justifyContent: 'center',
  },
  title: {
    fontSize: 16,
    fontWeight: '700',
  },
  closeBtn: {
    padding: 4,
  },
  subtitle: {
    fontSize: 12,
    lineHeight: 16,
    marginBottom: 10,
  },
  sampleButtonGroup: {
    flexDirection: 'row',
    gap: 8,
    marginBottom: 10,
    flexWrap: 'wrap',
  },
  sampleBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 8,
    borderWidth: 1,
    gap: 4,
  },
  sampleBtnText: {
    fontSize: 12,
    fontWeight: '600',
  },
  input: {
    borderRadius: 10,
    borderWidth: 1,
    padding: 12,
    fontSize: 13,
    minHeight: 140,
    marginBottom: 14,
  },
  actionsRow: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    gap: 10,
  },
  btn: {
    paddingHorizontal: 16,
    paddingVertical: 10,
    borderRadius: 10,
  },
  btnText: {
    fontSize: 13,
  },
});
