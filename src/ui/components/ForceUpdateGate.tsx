import React, { useEffect, useState, useCallback } from 'react';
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
} from 'react-native';
import Constants from 'expo-constants';
import { Ionicons } from '@expo/vector-icons';

const LOCAL_VERSION_CODE = Constants.expoConfig?.android?.versionCode ?? 9;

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

  const checkVersion = useCallback(async () => {
    try {
      const apiUrl = process.env.EXPO_PUBLIC_API_URL || 'https://api.riksho.com';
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
      } else {
        setUpdateRequired(false);
      }
    } catch {
      // Network error or offline — don't block user if backend is unreachable
    }
  }, []);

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

        <View style={styles.badgeContainer}>
          <Ionicons name="sparkles" size={14} color="#047A36" />
          <Text style={styles.badgeText}>NEW UPDATE AVAILABLE</Text>
        </View>

        <Text style={styles.title}>{config?.title || 'Update Required'}</Text>

        <Text style={styles.message}>
          {config?.message ||
            'A new version of DusMint Partner is available with important improvements. Please update from Google Play Store to continue receiving orders.'}
        </Text>

        <TouchableOpacity
          style={styles.updateButton}
          onPress={handleUpdatePress}
          activeOpacity={0.85}
        >
          <Ionicons name="logo-google-playstore" size={20} color="#FFFFFF" style={{ marginRight: 8 }} />
          <Text style={styles.updateButtonText}>Update Now</Text>
        </TouchableOpacity>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  overlay: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: 'rgba(15, 23, 42, 0.72)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 24,
    zIndex: 99999,
    elevation: 999,
  },
  card: {
    width: '100%',
    maxWidth: 360,
    backgroundColor: '#FFFFFF',
    borderRadius: 24,
    padding: 28,
    alignItems: 'center',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 12 },
    shadowOpacity: 0.25,
    shadowRadius: 24,
    elevation: 16,
  },
  iconContainer: {
    width: 84,
    height: 84,
    borderRadius: 22,
    backgroundColor: '#ECFDF5',
    borderWidth: 1,
    borderColor: '#BBF7D0',
    alignItems: 'center',
    justifyContent: 'center',
    padding: 10,
    marginBottom: 16,
  },
  logoImage: {
    width: '100%',
    height: '100%',
  },
  badgeContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#ECFDF5',
    paddingHorizontal: 12,
    paddingVertical: 5,
    borderRadius: 20,
    marginBottom: 12,
    gap: 6,
  },
  badgeText: {
    fontFamily: 'PlusJakartaSans-SemiBold',
    fontSize: 11,
    color: '#047A36',
    letterSpacing: 0.5,
  },
  title: {
    fontFamily: 'PlusJakartaSans-Bold',
    fontSize: 22,
    color: '#0F172A',
    marginBottom: 10,
    textAlign: 'center',
  },
  message: {
    fontFamily: 'PlusJakartaSans-Regular',
    fontSize: 14,
    color: '#475569',
    textAlign: 'center',
    lineHeight: 21,
    marginBottom: 24,
  },
  updateButton: {
    width: '100%',
    height: 50,
    borderRadius: 14,
    backgroundColor: '#047A36',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
  },
  updateButtonText: {
    fontFamily: 'PlusJakartaSans-SemiBold',
    fontSize: 16,
    color: '#FFFFFF',
  },
});
