import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Animated,
  Easing,
  Image,
  StyleSheet,
  View,
  useWindowDimensions,
} from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { useVendorAuthStore } from '../../state/useVendorAuthStore';

const VENDOR_LOGO_SOURCE = require('../../../assets/vendor_logo_new.png');
const MIN_SPLASH_MS = 1200;
const MAX_HYDRATION_WAIT_MS = 5000;

function resolveVendorInitialRoute():
  | 'LanguageSelect'
  | 'VendorLogin'
  | 'VendorOnboarding'
  | 'Tabs' {
  const { selectedLanguage, isAuthenticated, hasActiveVendor } =
    useVendorAuthStore.getState();
  if (!selectedLanguage) return 'LanguageSelect';
  if (!isAuthenticated) return 'VendorLogin';
  if (!hasActiveVendor) return 'VendorOnboarding';
  return 'Tabs';
}

export const VendorSplashScreen: React.FC<{ navigation: any }> = ({ navigation }) => {
  const { width: screenWidth } = useWindowDimensions();
  const isHydrated = useVendorAuthStore((s) => s.isHydrated);
  const [minDelayDone, setMinDelayDone] = useState(false);
  const hasNavigatedRef = useRef(false);

  // Start visible (opacity 0.92 + gentle 0.96 -> 1.0 settle) so handoff from native splash has zero blank flash.
  const entranceOpacity = useRef(new Animated.Value(0.92)).current;
  const entranceScale = useRef(new Animated.Value(0.96)).current;

  const logoWidth = useMemo(() => {
    return Math.min(280, Math.max(200, screenWidth * 0.6));
  }, [screenWidth]);

  useEffect(() => {
    Animated.parallel([
      Animated.timing(entranceOpacity, {
        toValue: 1,
        duration: 240,
        easing: Easing.out(Easing.quad),
        useNativeDriver: true,
      }),
      Animated.timing(entranceScale, {
        toValue: 1,
        duration: 280,
        easing: Easing.out(Easing.cubic),
        useNativeDriver: true,
      }),
    ]).start();
  }, [entranceOpacity, entranceScale]);

  useEffect(() => {
    const minTimer = setTimeout(() => {
      setMinDelayDone(true);
    }, MIN_SPLASH_MS);

    const safetyTimer = setTimeout(() => {
      if (hasNavigatedRef.current) return;
      hasNavigatedRef.current = true;
      navigation.replace(resolveVendorInitialRoute());
    }, MAX_HYDRATION_WAIT_MS);

    return () => {
      clearTimeout(minTimer);
      clearTimeout(safetyTimer);
    };
  }, [navigation]);

  useEffect(() => {
    const storeHydrated = isHydrated || Boolean(useVendorAuthStore.persist?.hasHydrated?.());
    if (!minDelayDone || !storeHydrated || hasNavigatedRef.current) {
      return;
    }

    hasNavigatedRef.current = true;
    navigation.replace(resolveVendorInitialRoute());
  }, [minDelayDone, isHydrated, navigation]);

  return (
    <View style={styles.container}>
      <StatusBar style="dark" backgroundColor="transparent" translucent />
      <Animated.View
        style={[
          styles.logoWrapper,
          {
            opacity: entranceOpacity,
            transform: [{ scale: entranceScale }],
          },
        ]}
      >
        <Image
          source={VENDOR_LOGO_SOURCE}
          style={{ width: logoWidth, height: logoWidth }}
          resizeMode="contain"
          fadeDuration={0}
          accessibilityLabel="DusMint Vendor"
        />
      </Animated.View>
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#FFFFFF',
    justifyContent: 'center',
    alignItems: 'center',
  },
  logoWrapper: {
    justifyContent: 'center',
    alignItems: 'center',
  },
});
