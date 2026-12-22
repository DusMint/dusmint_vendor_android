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
import { Ionicons } from '@expo/vector-icons';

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

  const tryPlayInAppUpdate = useCallback(async (isImmediate: boolean): Promise<boolean> => {
    try {
      const mod = NativeModules?.InAppUpdate;
      if (!mod?.checkAndStartUpdate) return false;
      const res = await mod.checkAndStartUpdate(isImmediate);
      return Boolean(res?.started);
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
        if (
          data.latest_version_code > LOCAL_VERSION_CODE &&
          !hasTriggeredSoftUpdateRef.current
        ) {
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
    const startedInApp = await tryPlayInAppUpdate(true);
    if (startedInApp) return;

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

  return (
    <View style={styles.overlay}>
      <StatusBar barStyle="light-content" backgroundColor="#047A36" />
      <View style={styles.card}>
        <View style={styles.iconContainer}>
          <Image
            source={require('../../../assets/vendor_logo_new.png')}
            style={styles.logoImage}
            resizeMode="contain"
          />
        </View>

        <Text style={styles.title}>{config?.title || 'Update Required'}</Text>
        <Text style={styles.titleHi}>नया अपडेट उपलब्ध है</Text>

        <View style={styles.copyBlock}>
          <Text style={styles.message}>
            {config?.message || 'Please update DusMint Partner to get new orders.'}
          </Text>
          <Text style={styles.messageHi}>
            नए ऑर्डर पाने के लिए कृपया ऐप अपडेट करें।
          </Text>
        </View>

        <TouchableOpacity
          style={styles.updateButton}
          onPress={handleUpdatePress}
          activeOpacity={0.85}
        >
          <Ionicons name="logo-google-playstore" size={18} color="#FFFFFF" style={{ marginRight: 8 }} />
          <Text style={styles.updateButtonText}>Update Now  •  अभी अपडेट करें</Text>
        </TouchableOpacity>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  overlay: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: 'rgba(15, 23, 42, 0.78)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 24,
    zIndex: 99999,
    elevation: 999,
  },
  card: {
    width: '100%',
    maxWidth: 350,
    backgroundColor: '#FFFFFF',
    borderRadius: 24,
    paddingVertical: 26,
    paddingHorizontal: 22,
    alignItems: 'center',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 12 },
    shadowOpacity: 0.25,
    shadowRadius: 20,
    elevation: 16,
  },
  iconContainer: {
    width: 68,
    height: 68,
    borderRadius: 18,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    alignItems: 'center',
    justifyContent: 'center',
    padding: 6,
    marginBottom: 14,
    overflow: 'hidden',
  },
  logoImage: {
    width: '100%',
    height: '100%',
  },
  title: {
    fontFamily: 'PlusJakartaSans-Bold',
    fontSize: 20,
    color: '#0F172A',
    marginBottom: 2,
    textAlign: 'center',
  },
  titleHi: {
    fontFamily: 'PlusJakartaSans-SemiBold',
    fontSize: 13,
    color: '#047A36',
    marginBottom: 14,
    textAlign: 'center',
  },
  copyBlock: {
    alignItems: 'center',
    marginBottom: 22,
    gap: 6,
  },
  message: {
    fontFamily: 'PlusJakartaSans-Medium',
    fontSize: 14,
    color: '#475569',
    textAlign: 'center',
    lineHeight: 20,
  },
  messageHi: {
    fontFamily: 'PlusJakartaSans-Regular',
    fontSize: 13.5,
    color: '#64748B',
    textAlign: 'center',
    lineHeight: 20,
  },
  updateButton: {
    width: '100%',
    height: 48,
    borderRadius: 14,
    backgroundColor: '#047A36',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
  },
  updateButtonText: {
    fontFamily: 'PlusJakartaSans-SemiBold',
    fontSize: 14.5,
    color: '#FFFFFF',
  },
});
