import { Ionicons } from '@expo/vector-icons';
import { StatusBar } from 'expo-status-bar';
import React, { useState } from 'react';
import {
  Platform,
  SafeAreaView,
  StatusBar as RNStatusBar,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { ClipodaTool } from './src/clipoda/screens/ClipodaTool';

export const THEMES = {
  dark: {
    bg: '#000000',
    card: '#0a0a0a',
    cardBorder: '#262626',
    inputBg: '#121212',
    inputBorder: '#2a2a2a',
    text: '#FFFFFF',
    textMuted: '#888888',
    cyan: '#00DFD8',
    cyanDark: '#003332',
    red: '#FF453A',
    green: '#30D158',
    amber: '#FFD60A',
    headerBg: '#000000',
    activeToolBarBg: '#0a0a0a',
    subBorder: '#222222',
    btnPrimaryBg: '#00DFD8',
    btnPrimaryText: '#000000',
    statusBar: 'light' as const,
  },
  light: {
    bg: '#F8FAFC',
    card: '#FFFFFF',
    cardBorder: '#E2E8F0',
    inputBg: '#F1F5F9',
    inputBorder: '#CBD5E1',
    text: '#0F172A',
    textMuted: '#64748B',
    cyan: '#0284C7',
    cyanDark: '#E0F2FE',
    red: '#DC2626',
    green: '#16A34A',
    amber: '#D97706',
    headerBg: '#FFFFFF',
    activeToolBarBg: '#F1F5F9',
    subBorder: '#E2E8F0',
    btnPrimaryBg: '#0284C7',
    btnPrimaryText: '#FFFFFF',
    statusBar: 'dark' as const,
  },
};

export default function App() {
  // Default permanent dark mode (theme toggle removed per user request)
  const colors = THEMES.dark;
  const theme = 'dark' as const;
  const [isProjectLoaded, setIsProjectLoaded] = useState(false);

  const TOP_SAFE_PADDING =
    Platform.OS === 'android'
      ? RNStatusBar.currentHeight
        ? RNStatusBar.currentHeight + 8
        : 42
      : 12;

  return (
    <SafeAreaView style={[styles.container, { backgroundColor: colors.bg }]}>
      <StatusBar style="light" />

      {/* App Top Bar - Hidden on post-extract screen to maximize space and remove clutter */}
      {!isProjectLoaded && (
        <View
          style={[
            styles.header,
            {
              backgroundColor: colors.headerBg,
              borderBottomColor: colors.cardBorder,
              paddingTop: TOP_SAFE_PADDING,
            },
          ]}
        >
          <View style={styles.headerLeft}>
            <View style={[styles.logoBadge, { backgroundColor: colors.cyan + '20' }]}>
              <Ionicons name="film-outline" size={20} color={colors.cyan} />
            </View>
            <View>
              <View style={styles.titleRow}>
                <Text style={[styles.appTitle, { color: colors.text }]}>Clipoda</Text>
                <View style={[styles.versionBadge, { backgroundColor: colors.cyan + '18' }]}>
                  <Text style={[styles.versionText, { color: colors.cyan }]}>v1.0</Text>
                </View>
              </View>
              <Text style={[styles.appSubtitle, { color: colors.textMuted }]}>
                Video + Subtitle Frame Capture
              </Text>
            </View>
          </View>
        </View>
      )}

      {/* Main Clipoda Tool Screen */}
      <View style={{ flex: 1, backgroundColor: colors.bg }}>
        <ClipodaTool
          theme={theme}
          colors={colors}
          onProjectChange={(loaded) => setIsProjectLoaded(loaded)}
        />
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingBottom: 12,
    borderBottomWidth: 1,
  },
  headerLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  logoBadge: {
    width: 38,
    height: 38,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  titleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  appTitle: {
    fontSize: 18,
    fontWeight: '800',
    letterSpacing: -0.3,
  },
  versionBadge: {
    paddingHorizontal: 6,
    paddingVertical: 1,
    borderRadius: 6,
  },
  versionText: {
    fontSize: 10,
    fontWeight: '700',
  },
  appSubtitle: {
    fontSize: 11,
    marginTop: 1,
    fontWeight: '500',
  },
  themeToggleBtn: {
    width: 38,
    height: 38,
    borderRadius: 10,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
