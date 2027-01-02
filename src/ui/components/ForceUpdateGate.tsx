import React, { useEffect, useState, useCallback, useRef } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  Image,
  Linking,
  BackHandler,
  AppState,
  AppStateStatus,
  StatusBar,
  NativeModules,
} from 'react-native';
import Constants from 'expo-constants';

const NATIVE_CONSTANTS = NativeModules?.InAppUpdate?.getConstants?.();
const LOCAL_VERSION_CODE =
  Number(NATIVE_CONSTANTS?.versionCode) || Constants.expoConfig?.android?.versionCode || 10;

interface VersionConfig {
  app: string;
  min_version_code: number;
  latest_version_code: number;
  force_update: boolean;
  title: string;
  message: string;
  store_url: string;
  web_url: string;
}

export function ForceUpdateGate() {
  const [updateRequired, setUpdateRequired] = useState(false);
  const [config, setConfig] = useState<VersionConfig | null>(null);
  const hasTriggeredSoftUpdateRef = useRef(false);
  const hasTriggeredForceSheetRef = useRef(false);
  const didDismissInAppSheetRef = useRef(false);

  const tryPlayInAppUpdate = useCallback(async (isImmediate: boolean): Promise<boolean> => {
    try {
      const mod = NativeModules?.InAppUpdate;
      if (!mod?.checkAndStartUpdate) return false;
      const res = await mod.checkAndStartUpdate(isImmediate);
      const started = Boolean(res?.started);
      if (isImmediate && started && res?.accepted === false) {
        didDismissInAppSheetRef.current = true;
        return false;
      }
      return started;
    } catch {
      return false;
    }
  }, []);

  const checkVersion = useCallback(async () => {
    try {
      const apiUrl = (process.env.EXPO_PUBLIC_API_URL || 'https://api.riksho.com')
        .replace(/\/api\/v1\/?$/, '')
        .replace(/\/+$/, '');
      const controller = new AbortController();
      const timeoutId = setTimeout(() => controller.abort(), 6000);

      const response = await fetch(`${apiUrl}/app/version?app=dusmint_partner`, {
        signal: controller.signal,
        headers: { Accept: 'application/json' },
      });
      clearTimeout(timeoutId);

      if (!response.ok) return;

      const data: VersionConfig = await response.json();
      setConfig(data);

      if (data.force_update && LOCAL_VERSION_CODE < data.min_version_code) {
        setUpdateRequired(true);
        if (!hasTriggeredForceSheetRef.current) {
          hasTriggeredForceSheetRef.current = true;
          tryPlayInAppUpdate(true);
        }
      } else {
        setUpdateRequired(false);
        if (!hasTriggeredSoftUpdateRef.current) {
          hasTriggeredSoftUpdateRef.current = true;
          tryPlayInAppUpdate(false);
        }
      }
    } catch {
      // Ignore transient version check errors without opening unsolicited update prompts
    }
  }, [tryPlayInAppUpdate]);

  useEffect(() => {
    checkVersion();

    const handleAppStateChange = (nextState: AppStateStatus) => {
      if (nextState === 'active') {
        checkVersion();
      }
    };

    const sub = AppState.addEventListener('change', handleAppStateChange);
    return () => sub.remove();
  }, [checkVersion]);

  useEffect(() => {
    if (!updateRequired) return;
    const onBackPress = () => true;
    const subscription = BackHandler.addEventListener('hardwareBackPress', onBackPress);
    return () => subscription.remove();
  }, [updateRequired]);

  if (!updateRequired) {
    return null;
  }

  const handleUpdatePress = async () => {
    if (!didDismissInAppSheetRef.current) {
      const startedInApp = await tryPlayInAppUpdate(true);
      if (startedInApp) return;
    }

    const storeUrl = config?.store_url || 'market://details?id=com.dusmint.vendor';
    const webUrl = config?.web_url || 'https://play.google.com/store/apps/details?id=com.dusmint.vendor';

    try {
      const supported = await Linking.canOpenURL(storeUrl);
      if (supported) {
        await Linking.openURL(storeUrl);
      } else {
        await Linking.openURL(webUrl);
      }
    } catch {
      await Linking.openURL(webUrl).catch(() => {});
    }
  };

  const headerText = config?.title?.trim() || 'Update required';
  const bodyText =
    config?.message?.trim() ||
    'You are using an older version of the app. For better performance and new features, update the app';

  return (
    <View style={styles.screen}>
      <StatusBar barStyle="dark-content" backgroundColor="#FFFFFF" />
      <View style={styles.content}>
        <Image
          source={require('../../../assets/images/update_required.png')}
          style={styles.illustration}
          resizeMode="contain"
        />

        {/* Segmented Emerald Accent Line */}
        <View style={styles.dividerRow}>
          <View style={styles.dividerLong} />
          <View style={styles.dividerShort} />
          <View style={styles.dividerTiny} />
          <View style={styles.dividerLong} />
        </View>

        <Text style={styles.title}>{headerText}</Text>

        <Text style={styles.message}>{bodyText}</Text>

        <TouchableOpacity
          style={styles.updateButton}
          onPress={handleUpdatePress}
          activeOpacity={0.85}
        >
          <Text style={styles.updateButtonText}>UPDATE NOW</Text>
        </TouchableOpacity>
      </View>
    </View>
  );
}

const DUSMINT_ACCENT = '#047A36';

const styles = StyleSheet.create({
  screen: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: '#FFFFFF',
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: 32,
    zIndex: 99999,
    elevation: 999,
  },
  content: {
    width: '100%',
    maxWidth: 340,
    alignItems: 'center',
  },
  illustration: {
    width: 196,
    height: 196,
    marginBottom: 42,
  },
  dividerRow: {
    width: '82%',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    marginBottom: 22,
  },
  dividerLong: {
    flex: 1,
    height: 2.5,
    borderRadius: 2,
    backgroundColor: DUSMINT_ACCENT,
  },
  dividerShort: {
    width: 24,
    height: 2.5,
    borderRadius: 2,
    backgroundColor: DUSMINT_ACCENT,
  },
  dividerTiny: {
    width: 10,
    height: 2.5,
    borderRadius: 2,
    backgroundColor: DUSMINT_ACCENT,
  },
  title: {
    fontFamily: 'PlusJakartaSans-Bold',
    fontSize: 20,
    color: '#0F172A',
    marginBottom: 10,
    textAlign: 'center',
  },
  message: {
    fontFamily: 'PlusJakartaSans-Medium',
    fontSize: 13.5,
    color: '#64748B',
    textAlign: 'center',
    lineHeight: 20,
    marginBottom: 30,
    paddingHorizontal: 8,
  },
  updateButton: {
    width: '76%',
    minWidth: 210,
    height: 48,
    borderRadius: 10,
    backgroundColor: DUSMINT_ACCENT,
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: DUSMINT_ACCENT,
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.24,
    shadowRadius: 8,
    elevation: 4,
  },
  updateButtonText: {
    fontFamily: 'PlusJakartaSans-Bold',
    fontSize: 13.5,
    lineHeight: 17,
    includeFontPadding: false,
    textAlignVertical: 'center',
    letterSpacing: 0.8,
    color: '#FFFFFF',
  },
});
