import React, { useState, useRef, useEffect } from 'react';
import {
  View,
  StyleSheet,
  LogBox,
  Animated,
  TouchableOpacity,
  Text,
  TextInput,
  Modal,
  Vibration,
} from 'react-native';

// Enforce PlusJakartaSans-Regular as global default font & disable OS font scaling so every Android phone renders identically
// @ts-ignore
if (Text.defaultProps == null) Text.defaultProps = {};
// @ts-ignore
Text.defaultProps.allowFontScaling = false;
// @ts-ignore
Text.defaultProps.maxFontSizeMultiplier = 1;
// @ts-ignore
Text.defaultProps.style = { fontFamily: 'PlusJakartaSans-Regular' };

// @ts-ignore
if (TextInput.defaultProps == null) TextInput.defaultProps = {};
// @ts-ignore
TextInput.defaultProps.allowFontScaling = false;
// @ts-ignore
TextInput.defaultProps.maxFontSizeMultiplier = 1;
// @ts-ignore
TextInput.defaultProps.style = { fontFamily: 'PlusJakartaSans-Regular' };
import { StatusBar } from 'expo-status-bar';
import { NavigationContainer, createNavigationContainerRef } from '@react-navigation/native';

const navigationRef = createNavigationContainerRef<any>();
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import { createBottomTabNavigator, BottomTabBarProps } from '@react-navigation/bottom-tabs';
import { SafeAreaProvider, useSafeAreaInsets } from 'react-native-safe-area-context';
import { useFonts } from 'expo-font';
import Svg, { Defs, LinearGradient as SvgGradient, Stop, Rect } from 'react-native-svg';
import { Ionicons } from '@expo/vector-icons';
import { Colors } from '@dusmint/ui';
import { VendorOrdersScreen } from './src/screens/orders/VendorOrdersScreen';
import { VendorPackScreen } from './src/screens/orders/VendorPackScreen';
import { VendorStockScreen } from './src/screens/stock/VendorStockScreen';
import { VendorEarningsScreen } from './src/screens/earnings/VendorEarningsScreen';
import { VendorRechargeScreen } from './src/screens/recharge/VendorRechargeScreen';
import { VendorProfileScreen } from './src/screens/profile/VendorProfileScreen';
import { VendorReferEarnScreen } from './src/screens/profile/VendorReferEarnScreen';
import { LanguageSelectScreen } from './src/screens/language/LanguageSelectScreen';
import { VendorSplashScreen } from './src/screens/onboarding/VendorSplashScreen';
import { VendorLoginScreen } from './src/screens/auth/VendorLoginScreen';
import { VendorOtpScreen } from './src/screens/auth/VendorOtpScreen';
import { VendorOnboardingScreen } from './src/screens/onboarding/VendorOnboardingScreen';
import { VendorVoiceModal } from './src/screens/voice/VendorVoiceModal';
import { useVendorAuthStore } from './src/state/useVendorAuthStore';
import { useVendorStockStore } from './src/state/useVendorStockStore';
import { dusmintApi } from './src/api-client/client';
import { initVendorNetworkMonitoring } from './src/state/useVendorNetworkStore';
import { OfflineTopBanner } from './src/ui/components/OfflineTopBanner';
import { ForceUpdateGate } from './src/ui/components/ForceUpdateGate';
import {
  registerVendorBackgroundMessageHandler,
  registerVendorPushToken,
  attachVendorPushListeners,
  emitNewOrderPushSignal,
} from './src/services/pushNotifications';
import { subscribeVendorOrders } from './src/services/realtimeOrders';

registerVendorBackgroundMessageHandler();

// Suppress dev-mode LogBox banners to prevent bottom navigation occlusion
LogBox.ignoreAllLogs(true);

const Tab = createBottomTabNavigator();
const Stack = createNativeStackNavigator();

function CustomVendorTabBar({ state, descriptors, navigation, insets }: BottomTabBarProps) {
  const bottomInset = insets.bottom > 0 ? insets.bottom : 8;
  const [barWidth, setBarWidth] = useState(0);
  const [isVoiceModalOpen, setIsVoiceModalOpen] = useState(false);
  const pendingOrdersCount = useVendorAuthStore((s) => s.pendingOrdersCount ?? 0);
  const activeVendorId = useVendorAuthStore((s) => s.activeVendor?.id);

  // Prefetch inventory so voice commands work immediately even before visiting Stock tab
  useEffect(() => {
    if (!activeVendorId || useVendorStockStore.getState().items.length > 0) return;
    dusmintApi
      .getVendorStock(activeVendorId)
      .then((stock) => {
        if (Array.isArray(stock) && stock.length > 0 && useVendorStockStore.getState().items.length === 0) {
          useVendorStockStore.getState().setItems(stock);
        }
      })
      .catch(() => {});
  }, [activeVendorId]);

  // Animated sliding indicator value tracking route index (0, 1, 2, 3)
  const slideAnim = useRef(new Animated.Value(state.index)).current;

  // Scale animation for each of the 4 tabs
  const scaleAnims = useRef([
    new Animated.Value(state.index === 0 ? 1.14 : 1.0),
    new Animated.Value(state.index === 1 ? 1.14 : 1.0),
    new Animated.Value(state.index === 2 ? 1.14 : 1.0),
    new Animated.Value(state.index === 3 ? 1.14 : 1.0),
  ]).current;

  // Pulsing animation for the Voice Assistant visualizer ring
  const pulseAnim = useRef(new Animated.Value(1)).current;

  useEffect(() => {
    // 1. Smooth spring slide of the gray pill
    Animated.spring(slideAnim, {
      toValue: state.index,
      useNativeDriver: true,
      tension: 65,
      friction: 10,
    }).start();

    // 2. Smooth scale enlargement for active tab, smooth scale down for others
    scaleAnims.forEach((anim, i) => {
      Animated.spring(anim, {
        toValue: i === state.index ? 1.14 : 1.0,
        useNativeDriver: true,
        tension: 90,
        friction: 8,
      }).start();
    });
  }, [state.index, slideAnim, scaleAnims]);

  useEffect(() => {
    if (isVoiceModalOpen) {
      Animated.loop(
        Animated.sequence([
          Animated.timing(pulseAnim, {
            toValue: 1.25,
            duration: 800,
            useNativeDriver: true,
          }),
          Animated.timing(pulseAnim, {
            toValue: 1,
            duration: 800,
            useNativeDriver: true,
          }),
        ])
      ).start();
    } else {
      pulseAnim.setValue(1);
    }
  }, [isVoiceModalOpen, pulseAnim]);

  // 5 slots: Slot 0 (Orders), Slot 1 (Stock), Slot 2 (Mic), Slot 3 (Recharge), Slot 4 (Profile)
  const numSlots = 5;
  const slotWidth = barWidth > 0 ? barWidth / numSlots : 0;

  const renderTabButton = (route: any, index: number) => {
    const { options } = descriptors[route.key];
    const isFocused = state.index === index;

    const label =
      options.tabBarLabel !== undefined
        ? options.tabBarLabel
        : options.title !== undefined
        ? options.title
        : route.name;

    let iconName: keyof typeof Ionicons.glyphMap = 'receipt-outline';
    if (route.name === 'VendorOrders') {
      iconName = isFocused ? 'receipt' : 'receipt-outline';
    } else if (route.name === 'VendorStock') {
      iconName = isFocused ? 'grid' : 'grid-outline';
    } else if (route.name === 'VendorRecharge') {
      iconName = isFocused ? 'flash' : 'flash-outline';
    } else if (route.name === 'VendorProfile') {
      iconName = isFocused ? 'person' : 'person-outline';
    }

    const onPress = () => {
      const event = navigation.emit({
        type: 'tabPress',
        target: route.key,
        canPreventDefault: true,
      });

      if (!isFocused && !event.defaultPrevented) {
        navigation.navigate(route.name);
      }
    };

    const onLongPress = () => {
      navigation.emit({
        type: 'tabLongPress',
        target: route.key,
      });
    };

    return (
      <TouchableOpacity
        key={route.key}
        accessibilityRole="button"
        accessibilityState={isFocused ? { selected: true } : {}}
        accessibilityLabel={options.tabBarAccessibilityLabel}
        testID={options.tabBarTestID}
        onPress={onPress}
        onLongPress={onLongPress}
        style={styles.tabButton}
        activeOpacity={0.8}
      >
        <View style={styles.tabContent}>
          <View style={styles.iconWrapper}>
            <Animated.View style={{ transform: [{ scale: scaleAnims[index] }] }}>
              <Ionicons
                name={iconName}
                size={24}
                color={isFocused ? '#047A36' : '#475569'}
              />
            </Animated.View>
            {route.name === 'VendorOrders' && pendingOrdersCount > 0 && (
              <View style={styles.orderBadge}>
                <Text style={styles.orderBadgeText}>
                  {pendingOrdersCount > 99 ? '99+' : pendingOrdersCount}
                </Text>
              </View>
            )}
          </View>
          <Text
            style={[
              styles.tabLabel,
              isFocused ? styles.tabLabelActive : styles.tabLabelInactive,
            ]}
            numberOfLines={1}
          >
            {label as string}
          </Text>
        </View>
      </TouchableOpacity>
    );
  };

  return (
    <>
      <View
        onLayout={(e) => setBarWidth(e.nativeEvent.layout.width)}
        style={[
          styles.tabBarContainer,
          {
            height: 68 + bottomInset,
            paddingBottom: bottomInset,
          },
        ]}
      >
        {/* Smooth Sliding Capsule Pill Track (Skips center slot 2 where Mic sits) */}
        {slotWidth > 0 && (
          <View style={StyleSheet.absoluteFill} pointerEvents="none">
            <Animated.View
              style={[
                styles.sliderTrack,
                {
                  width: slotWidth,
                  transform: [
                    {
                      translateX: slideAnim.interpolate({
                        inputRange: [0, 1, 2, 3],
                        outputRange: [0, slotWidth, slotWidth * 3, slotWidth * 4],
                      }),
                    },
                  ],
                },
              ]}
            >
              <View style={styles.grayPill} />
            </Animated.View>
          </View>
        )}

        {/* 5-Slot Tab Row: [Orders] [Stock] [Popped-Out Mic] [Earnings] [Profile] */}
        <View style={styles.tabButtonsRow}>
          {/* Slot 0: Orders */}
          {state.routes[0] && renderTabButton(state.routes[0], 0)}

          {/* Slot 1: Stock */}
          {state.routes[1] && renderTabButton(state.routes[1], 1)}

          {/* Slot 2: Popped-Out Center AI Mic Button */}
          <View style={styles.micSlotContainer}>
            <Animated.View style={{ transform: [{ scale: pulseAnim }] }}>
              <TouchableOpacity
                activeOpacity={0.85}
                onPress={() => {
                  Vibration.vibrate(35);
                  setIsVoiceModalOpen(true);
                }}
                style={styles.micPoppedButton}
              >
                <Ionicons name="mic" size={26} color="#047A36" />
              </TouchableOpacity>
            </Animated.View>
            <Text style={styles.micSubLabel}>Speak</Text>
          </View>

          {/* Slot 3: Recharge */}
          {state.routes[2] && renderTabButton(state.routes[2], 2)}

          {/* Slot 4: Profile */}
          {state.routes[3] && renderTabButton(state.routes[3], 3)}
        </View>
      </View>

      {/* Real-time Multilingual Google Voice Assistant Modal */}
      <VendorVoiceModal
        visible={isVoiceModalOpen}
        onClose={() => setIsVoiceModalOpen(false)}
        onOpenRecharge={() => {
          setIsVoiceModalOpen(false);
          navigation.navigate('VendorRecharge', { showRechargeRequired: true });
        }}
      />
    </>
  );
}

function VendorTabs() {
  return (
    <Tab.Navigator
      tabBar={(props) => <CustomVendorTabBar {...props} />}
      screenOptions={{
        headerShown: false,
      }}
    >
      <Tab.Screen
        name="VendorOrders"
        component={VendorOrdersScreen}
        options={{ tabBarLabel: 'Orders' }}
      />
      <Tab.Screen
        name="VendorStock"
        component={VendorStockScreen}
        options={{ tabBarLabel: 'Stock' }}
      />
      <Tab.Screen
        name="VendorRecharge"
        component={VendorRechargeScreen}
        options={{ tabBarLabel: 'Recharge' }}
      />
      <Tab.Screen
        name="VendorProfile"
        component={VendorProfileScreen}
        options={{ tabBarLabel: 'Profile' }}
      />
    </Tab.Navigator>
  );
}

export default function App() {
  const [fontsLoaded] = useFonts({
    'PlusJakartaSans-Regular': require('./assets/font/PlusJakartaSans-Regular.ttf'),
    'PlusJakartaSans-Medium': require('./assets/font/PlusJakartaSans-Medium.ttf'),
    'PlusJakartaSans-SemiBold': require('./assets/font/PlusJakartaSans-SemiBold.ttf'),
    'PlusJakartaSans-Bold': require('./assets/font/PlusJakartaSans-Bold.ttf'),
    'Inter-Regular': require('./assets/font/PlusJakartaSans-Regular.ttf'),
    'Inter-Medium': require('./assets/font/PlusJakartaSans-Medium.ttf'),
    'Inter-SemiBold': require('./assets/font/PlusJakartaSans-SemiBold.ttf'),
    'Inter-Bold': require('./assets/font/PlusJakartaSans-Bold.ttf'),
    'Metropolis-Regular': require('./assets/font/PlusJakartaSans-Regular.ttf'),
    'Metropolis-Medium': require('./assets/font/PlusJakartaSans-Medium.ttf'),
    'Metropolis-SemiBold': require('./assets/font/PlusJakartaSans-SemiBold.ttf'),
    'Metropolis-Bold': require('./assets/font/PlusJakartaSans-SemiBold.ttf'),
    'Metropolis-ExtraBold': require('./assets/font/PlusJakartaSans-Bold.ttf'),
    'Poppins-Regular': require('./assets/font/PlusJakartaSans-Regular.ttf'),
    'Poppins-Medium': require('./assets/font/PlusJakartaSans-Medium.ttf'),
    'Poppins-SemiBold': require('./assets/font/PlusJakartaSans-SemiBold.ttf'),
    'Poppins-Bold': require('./assets/font/PlusJakartaSans-SemiBold.ttf'),
    'Poppins_400Regular': require('./assets/font/PlusJakartaSans-Regular.ttf'),
    'Poppins_500Medium': require('./assets/font/PlusJakartaSans-Medium.ttf'),
    'Poppins_600SemiBold': require('./assets/font/PlusJakartaSans-SemiBold.ttf'),
    'Poppins_700Bold': require('./assets/font/PlusJakartaSans-SemiBold.ttf'),
    'NotoSans-Regular': require('./assets/font/PlusJakartaSans-Regular.ttf'),
    'NotoSans-Medium': require('./assets/font/PlusJakartaSans-Medium.ttf'),
    'NotoSans-Bold': require('./assets/font/PlusJakartaSans-SemiBold.ttf'),
  });

  const accountAlert = useVendorAuthStore((s) => s.accountAlert);
  const logout = useVendorAuthStore((s) => s.logout);
  const authToken = useVendorAuthStore((s) => s.token);
  const isAuthenticated = useVendorAuthStore((s) => s.isAuthenticated);
  const activeVendorId = useVendorAuthStore((s) => s.activeVendor?.id);

  useEffect(() => {
    const cleanup = initVendorNetworkMonitoring();
    return () => cleanup?.();
  }, []);

  useEffect(() => {
    if (!isAuthenticated || !authToken) return;
    registerVendorPushToken(authToken, activeVendorId);
    const cleanupPush = attachVendorPushListeners(() => {
      if (navigationRef.isReady()) {
        try {
          navigationRef.navigate('Tabs', { screen: 'VendorOrders' });
        } catch {}
      }
    }, activeVendorId);
    return () => cleanupPush();
  }, [isAuthenticated, authToken, activeVendorId]);

  useEffect(() => {
    if (!isAuthenticated || !activeVendorId) return;
    const unsubOrdersWs = subscribeVendorOrders(activeVendorId, (evt) => {
      if (evt.event === 'new_order') {
        try {
          Vibration.vibrate([0, 500, 200, 500]);
        } catch {}
        const store = useVendorAuthStore.getState();
        store.setPendingOrdersCount((store.pendingOrdersCount || 0) + 1);
      }
    });
    return () => unsubOrdersWs();
  }, [isAuthenticated, activeVendorId]);

  if (!fontsLoaded) {
    return null;
  }

  return (
    <SafeAreaProvider>
      <NavigationContainer ref={navigationRef}>
        <StatusBar style="dark" />
        <Stack.Navigator initialRouteName="VendorSplash" screenOptions={{ headerShown: false }}>
          <Stack.Screen
            name="VendorSplash"
            component={VendorSplashScreen}
            options={{ animation: 'fade', animationDuration: 250, gestureEnabled: false }}
          />
          <Stack.Screen name="LanguageSelect" component={LanguageSelectScreen} />
          <Stack.Screen name="VendorLogin" component={VendorLoginScreen} />
          <Stack.Screen name="VendorOtp" component={VendorOtpScreen} />
          <Stack.Screen name="VendorOnboarding" component={VendorOnboardingScreen} />
          <Stack.Screen name="Tabs" component={VendorTabs} />
          <Stack.Screen name="VendorPack" component={VendorPackScreen} />
          <Stack.Screen name="VendorReferEarn" component={VendorReferEarnScreen} />
          <Stack.Screen name="VendorEarnings" component={VendorEarningsScreen} />
        </Stack.Navigator>
        <OfflineTopBanner />
        <ForceUpdateGate />

        {/* Global Shop Deleted / Number Blocked Popup */}
        <Modal
          visible={accountAlert !== null}
          transparent
          animationType="fade"
          statusBarTranslucent
        >
          <View style={styles.accountAlertBackdrop}>
            <View style={styles.accountAlertCard}>
              <View style={styles.accountAlertIconCircle}>
                <Ionicons
                  name={accountAlert === 'blocked' ? 'ban-outline' : 'storefront-outline'}
                  size={28}
                  color="#DC2626"
                />
              </View>
              <Text style={styles.accountAlertTitle}>
                {accountAlert === 'blocked' ? 'Number Blocked' : 'Shop Deleted'}
              </Text>
              <Text style={styles.accountAlertMessage}>
                {accountAlert === 'blocked'
                  ? 'Your number is blocked and shop deleted.'
                  : 'Your shop has been deleted.'}
              </Text>
              <TouchableOpacity
                style={styles.accountAlertBtn}
                activeOpacity={0.85}
                onPress={() => {
                  logout();
                  if (navigationRef.isReady()) {
                    navigationRef.reset({
                      index: 0,
                      routes: [{ name: 'VendorLogin' }],
                    });
                  }
                }}
              >
                <Text style={styles.accountAlertBtnText}>Okay</Text>
              </TouchableOpacity>
            </View>
          </View>
        </Modal>
      </NavigationContainer>
    </SafeAreaProvider>
  );
}

const styles = StyleSheet.create({
  tabBarContainer: {
    backgroundColor: '#FFFFFF',
    borderTopWidth: 1,
    borderTopColor: '#E2E8F0',
    position: 'relative',
    shadowColor: '#0F172A',
    shadowOffset: { width: 0, height: -3 },
    shadowOpacity: 0.05,
    shadowRadius: 8,
    elevation: 8,
  },
  sliderTrack: {
    position: 'absolute',
    top: 6,
    height: 54,
    alignItems: 'center',
    justifyContent: 'center',
  },
  grayPill: {
    width: 66,
    height: 52,
    borderRadius: 20,
    backgroundColor: '#F1F5F9',
    borderWidth: 1.2,
    borderColor: '#E2E8F0',
  },
  tabButtonsRow: {
    flexDirection: 'row',
    flex: 1,
    alignItems: 'center',
    paddingTop: 4,
  },
  tabButton: {
    flex: 1,
    height: 58,
    alignItems: 'center',
    justifyContent: 'center',
  },
  tabContent: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  iconWrapper: {
    position: 'relative',
    alignItems: 'center',
    justifyContent: 'center',
  },
  orderBadge: {
    position: 'absolute',
    top: -4,
    right: -10,
    backgroundColor: '#D9482B',
    minWidth: 18,
    minHeight: 18,
    borderRadius: 9,
    paddingHorizontal: 4,
    paddingVertical: 1,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1.5,
    borderColor: '#FFFFFF',
  },
  orderBadgeText: {
    fontFamily: 'PlusJakartaSans-SemiBold',
    fontSize: 9.5,
    color: '#FFFFFF',
    textAlign: 'center',
    lineHeight: 11,
    includeFontPadding: false,
    textAlignVertical: 'center',
  },
  tabLabel: {
    fontFamily: 'PlusJakartaSans-Medium',
    fontSize: 12,
    lineHeight: 15,
    includeFontPadding: false,
    textAlignVertical: 'center',
    marginTop: 3,
    letterSpacing: -0.2,
  },
  tabLabelActive: {
    fontFamily: 'PlusJakartaSans-SemiBold',
    color: '#047A36',
  },
  tabLabelInactive: {
    fontFamily: 'PlusJakartaSans-Regular',
    color: '#475569',
  },

  // Popped-Out Center Mic Button
  micSlotContainer: {
    flex: 1,
    height: 58,
    alignItems: 'center',
    justifyContent: 'center',
    zIndex: 10,
  },
  micPoppedButton: {
    width: 52,
    height: 52,
    borderRadius: 26,
    backgroundColor: '#FFFFFF',
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: -26,
    borderWidth: 2.5,
    borderColor: '#047A36',
    shadowColor: '#000000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 4,
    elevation: 4,
  },
  micSubLabel: {
    fontFamily: 'PlusJakartaSans-SemiBold',
    fontSize: 12,
    lineHeight: 15,
    includeFontPadding: false,
    textAlignVertical: 'center',
    color: '#047A36',
    marginTop: 3,
    letterSpacing: -0.2,
  },

  // Voice Assistant Preview Modal
  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(15, 23, 42, 0.45)',
    justifyContent: 'flex-end',
  },
  voiceSheet: {
    backgroundColor: '#FFFFFF',
    borderTopLeftRadius: 28,
    borderTopRightRadius: 28,
    paddingHorizontal: 24,
    paddingTop: 12,
    paddingBottom: 32,
    alignItems: 'center',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: -4 },
    shadowOpacity: 0.12,
    shadowRadius: 16,
    elevation: 20,
  },
  sheetHandle: {
    width: 38,
    height: 4,
    borderRadius: 2,
    backgroundColor: '#E2E8F0',
    marginBottom: 16,
  },
  voiceHeader: {
    alignItems: 'center',
    marginBottom: 20,
  },
  voiceTitle: {
    fontFamily: 'PlusJakartaSans-SemiBold',
    fontSize: 20,
    color: '#111117',
    marginBottom: 4,
  },
  voiceSubtitle: {
    fontFamily: 'PlusJakartaSans-Regular',
    fontSize: 13,
    color: '#64748B',
    textAlign: 'center',
  },
  visualizerContainer: {
    width: 100,
    height: 100,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 16,
  },
  pulseRing: {
    position: 'absolute',
    width: 96,
    height: 96,
    borderRadius: 48,
    backgroundColor: '#BBF7D0',
  },
  micCircleBig: {
    width: 64,
    height: 64,
    borderRadius: 32,
    backgroundColor: '#FFFFFF',
    borderWidth: 2.5,
    borderColor: '#047A36',
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: '#000000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.08,
    shadowRadius: 4,
    elevation: 3,
  },
  listeningBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#ECFDF5',
    borderWidth: 1,
    borderColor: '#BBF7D0',
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 20,
    marginBottom: 20,
  },
  listeningDot: {
    width: 7,
    height: 7,
    borderRadius: 4,
    backgroundColor: '#047A36',
    marginRight: 6,
  },
  listeningText: {
    fontFamily: 'PlusJakartaSans-SemiBold',
    fontSize: 12,
    lineHeight: 15,
    includeFontPadding: false,
    textAlignVertical: 'center',
    color: '#047A36',
  },
  examplesLabel: {
    fontFamily: 'PlusJakartaSans-Medium',
    fontSize: 10.5,
    color: '#94A3B8',
    letterSpacing: 0.5,
    marginBottom: 10,
    alignSelf: 'flex-start',
  },
  exampleChipsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    marginBottom: 24,
    width: '100%',
  },
  exampleChip: {
    backgroundColor: '#F8FAFC',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },
  exampleChipText: {
    fontFamily: 'PlusJakartaSans-Medium',
    fontSize: 12,
    lineHeight: 15,
    includeFontPadding: false,
    textAlignVertical: 'center',
    color: '#334155',
  },
  closeVoiceBtn: {
    width: '100%',
    backgroundColor: '#F1F5F9',
    height: 48,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
  },
  closeVoiceBtnText: {
    fontFamily: 'PlusJakartaSans-SemiBold',
    fontSize: 13.5,
    lineHeight: 17,
    includeFontPadding: false,
    textAlignVertical: 'center',
    color: '#475569',
  },
  accountAlertBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(15, 23, 42, 0.52)',
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: 28,
  },
  accountAlertCard: {
    width: '100%',
    backgroundColor: '#FFFFFF',
    borderRadius: 22,
    padding: 24,
    alignItems: 'center',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 10 },
    shadowOpacity: 0.16,
    shadowRadius: 20,
    elevation: 15,
  },
  accountAlertIconCircle: {
    width: 56,
    height: 56,
    borderRadius: 28,
    backgroundColor: '#FEF2F2',
    borderWidth: 1.5,
    borderColor: '#FECACA',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 14,
  },
  accountAlertTitle: {
    fontFamily: 'PlusJakartaSans-SemiBold',
    fontSize: 19,
    color: '#0F172A',
    marginBottom: 8,
  },
  accountAlertMessage: {
    fontFamily: 'PlusJakartaSans-Regular',
    fontSize: 14,
    color: '#475569',
    textAlign: 'center',
    lineHeight: 20,
    marginBottom: 20,
  },
  accountAlertBtn: {
    width: '100%',
    height: 46,
    borderRadius: 12,
    backgroundColor: '#047A36',
    alignItems: 'center',
    justifyContent: 'center',
  },
  accountAlertBtnText: {
    fontFamily: 'PlusJakartaSans-SemiBold',
    fontSize: 15,
    lineHeight: 19,
    includeFontPadding: false,
    textAlignVertical: 'center',
    color: '#FFFFFF',
  },
});


