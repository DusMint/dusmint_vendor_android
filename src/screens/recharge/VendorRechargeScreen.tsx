import React, { useState, useEffect, useCallback, useRef } from 'react';
import {
  View,
  Text,
  ScrollView,
  TouchableOpacity,
  StyleSheet,
  ActivityIndicator,
  RefreshControl,
  StatusBar,
  Animated,
  TextInput,
  Easing,
  AppState,
  Linking,
  DeviceEventEmitter,
  BackHandler,
  NativeModules,
  Keyboard,
  KeyboardAvoidingView,
  TouchableWithoutFeedback,
  Platform,
  Dimensions,
} from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Defs, LinearGradient as SvgGradient, Stop, Rect } from 'react-native-svg';
import { Ionicons } from '@expo/vector-icons';
import { useFocusEffect } from '@react-navigation/native';
import { useVendorAuthStore } from '../../state/useVendorAuthStore';
import { dusmintApi } from '../../api-client/client';
import {
  VendorActiveSubscriptionResponse,
  VendorSubscriptionPlan,
  VendorSubscriptionRecord,
} from '../../api-client/types';

const ITEMS_PER_PAGE = 5;
const { width: SCREEN_WIDTH, height: SCREEN_HEIGHT } = Dimensions.get('window');

const CELEBRATION_COLORS = [
  '#047A36',
  '#10B981',
  '#34D399',
  '#F59E0B',
  '#FBBF24',
  '#065F46',
  '#A7F3D0',
  '#0F172A',
];

function CelebrationRibbons() {
  const particles = useRef(
    Array.from({ length: 36 }).map((_, i) => {
      const isRibbon = i % 2 === 0;
      const angle = (i / 36) * Math.PI * 2;
      const distance = 60 + Math.random() * (SCREEN_WIDTH * 0.42);
      const xTarget = Math.cos(angle) * distance + (Math.random() - 0.5) * 45;
      const yBurst = -110 - Math.random() * 190;
      const yFall = SCREEN_HEIGHT * 0.4 + Math.random() * 220;
      const color = CELEBRATION_COLORS[i % CELEBRATION_COLORS.length];
      const width = isRibbon ? 5 + Math.random() * 3.5 : 6 + Math.random() * 4;
      const height = isRibbon ? 15 + Math.random() * 14 : 6 + Math.random() * 4;
      const rotation = Math.random() * 720 - 360;
      const delay = Math.random() * 280;

      return {
        id: i,
        isRibbon,
        xTarget,
        yBurst,
        yFall,
        color,
        width,
        height,
        rotation,
        delay,
        anim: new Animated.Value(0),
      };
    })
  ).current;

  useEffect(() => {
    const animations = particles.map((p) =>
      Animated.sequence([
        Animated.delay(p.delay),
        Animated.timing(p.anim, {
          toValue: 1,
          duration: 3800,
          easing: Easing.out(Easing.cubic),
          useNativeDriver: true,
        }),
      ])
    );

    Animated.stagger(28, animations).start();
  }, [particles]);

  return (
    <View
      pointerEvents="none"
      style={{
        position: 'absolute',
        top: 0,
        left: 0,
        right: 0,
        bottom: 0,
        justifyContent: 'center',
        alignItems: 'center',
        zIndex: 99999,
        elevation: 99999,
      }}
    >
      {particles.map((p) => {
        const translateX = p.anim.interpolate({
          inputRange: [0, 0.25, 0.5, 0.75, 1],
          outputRange: [
            0,
            p.xTarget * 0.7,
            p.xTarget + Math.sin(p.id) * 20,
            p.xTarget + Math.cos(p.id) * 28,
            p.xTarget + Math.sin(p.id * 2) * 36,
          ],
        });

        const translateY = p.anim.interpolate({
          inputRange: [0, 0.25, 1],
          outputRange: [0, p.yBurst, p.yBurst + p.yFall],
        });

        const rotate = p.anim.interpolate({
          inputRange: [0, 1],
          outputRange: ['0deg', `${p.rotation}deg`],
        });

        const rotateX = p.anim.interpolate({
          inputRange: [0, 0.25, 0.5, 0.75, 1],
          outputRange: ['0deg', '180deg', '360deg', '540deg', '720deg'],
        });

        const opacity = p.anim.interpolate({
          inputRange: [0, 0.05, 0.75, 1],
          outputRange: [0, 1, 0.95, 0],
        });

        const scale = p.anim.interpolate({
          inputRange: [0, 0.2, 0.8, 1],
          outputRange: [0.3, 1, 1, 0.6],
        });

        return (
          <Animated.View
            key={p.id}
            style={{
              position: 'absolute',
              width: p.width,
              height: p.height,
              backgroundColor: p.color,
              borderRadius: p.isRibbon ? 3 : 2,
              opacity,
              transform: [
                { translateX },
                { translateY },
                { rotate },
                { rotateX },
                { scale },
              ],
            }}
          />
        );
      })}
    </View>
  );
}

const FALLBACK_PLANS: VendorSubscriptionPlan[] = [
  {
    id: '20000000-0000-0000-0000-000000000001',
    name: 'Daily Pack',
    duration_hours: 24,
    original_price: 2900,
    price: 900,
    badge: 'popular',
    discount_label: '69% OFF',
    description: '24 hours continuous online shop access',
    is_active: true,
    sort_order: 1,
  },
  {
    id: '20000000-0000-0000-0000-000000000002',
    name: 'Monthly Pack',
    duration_hours: 720,
    original_price: 59900,
    price: 19900,
    badge: 'best_value',
    discount_label: '67% OFF',
    description: '30 days unlimited shop orders & priority visibility',
    is_active: true,
    sort_order: 2,
  },
];

function getRazorpayCheckout(): any | null {
  try {
    if (!NativeModules?.RNRazorpayCheckout) {
      return null;
    }
    // eslint-disable-next-line @typescript-eslint/no-var-requires
    const mod = require('react-native-razorpay');
    return mod?.default || mod;
  } catch {
    return null;
  }
}

function formatContinuousRemaining(expiresAt?: string | null): string {
  if (!expiresAt) return 'Active';
  const remainingMs = Math.max(0, new Date(expiresAt).getTime() - Date.now());
  if (remainingMs <= 0) return 'Expired';
  const totalMinutes = Math.floor(remainingMs / 60000);
  const days = Math.floor(totalMinutes / (60 * 24));
  const hours = Math.floor((totalMinutes % (60 * 24)) / 60);
  const minutes = totalMinutes % 60;
  if (days > 0) return hours > 0 ? `${days}d ${hours}h` : `${days}d`;
  if (hours > 0) return `${hours}h ${minutes}m`;
  return `${minutes}m`;
}

function formatHistoryDate(isoString: string): string {
  try {
    const d = new Date(isoString);
    const sameYear = d.getFullYear() === new Date().getFullYear();
    return d.toLocaleDateString('en-IN', {
      day: '2-digit',
      month: 'short',
      ...(sameYear ? {} : { year: 'numeric' }),
      hour: '2-digit',
      minute: '2-digit',
    });
  } catch {
    return isoString;
  }
}

function formatCompactPlanTitle(name: string): string {
  const clean = (name || '').trim();
  if (/daily/i.test(clean)) return 'Daily';
  if (/monthly/i.test(clean)) return 'Monthly';
  if (/weekly/i.test(clean)) return 'Weekly';
  return clean.replace(/\s*pack$/i, '') || clean;
}

function formatRupeeClean(amount: number): string {
  const rounded = Math.round(amount * 100) / 100;
  return Number.isInteger(rounded) ? `₹${rounded}` : `₹${rounded.toFixed(2)}`;
}

const GlowingStatusDot = ({ active }: { active: boolean }) => {
  const pulseAnim = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    if (!active) {
      pulseAnim.setValue(0);
      return;
    }
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(pulseAnim, { toValue: 1, duration: 1100, useNativeDriver: true }),
        Animated.timing(pulseAnim, { toValue: 0, duration: 1100, useNativeDriver: true }),
      ])
    );
    loop.start();
    return () => loop.stop();
  }, [active, pulseAnim]);

  if (!active) {
    return <View style={styles.dotInactive} />;
  }

  return (
    <View style={styles.dotWrap}>
      <Animated.View
        style={[
          styles.dotPulse,
          {
            opacity: pulseAnim.interpolate({ inputRange: [0, 1], outputRange: [0.6, 0] }),
            transform: [{ scale: pulseAnim.interpolate({ inputRange: [0, 1], outputRange: [1, 2.1] }) }],
          },
        ]}
      />
      <View style={styles.dotActive} />
    </View>
  );
};

const ModernToggleSwitch = ({
  value,
  onValueChange,
  disabled,
}: {
  value: boolean;
  onValueChange: (val: boolean) => void;
  disabled?: boolean;
}) => {
  const animVal = useRef(new Animated.Value(value ? 1 : 0)).current;

  useEffect(() => {
    Animated.spring(animVal, {
      toValue: value ? 1 : 0,
      friction: 7,
      tension: 65,
      useNativeDriver: false,
    }).start();
  }, [value, animVal]);

  const trackColor = animVal.interpolate({
    inputRange: [0, 1],
    outputRange: ['#CBD5E1', '#047A36'],
  });
  const thumbTranslateX = animVal.interpolate({
    inputRange: [0, 1],
    outputRange: [2, 22],
  });

  return (
    <TouchableOpacity
      activeOpacity={0.85}
      disabled={disabled}
      onPress={() => onValueChange(!value)}
      style={{ opacity: disabled ? 0.6 : 1 }}
    >
      <Animated.View style={[styles.toggleTrack, { backgroundColor: trackColor }]}>
        <Animated.View
          style={[styles.toggleThumb, { transform: [{ translateX: thumbTranslateX }] }]}
        />
      </Animated.View>
    </TouchableOpacity>
  );
};

export const VendorRechargeScreen: React.FC<{ navigation: any; route?: any }> = ({
  navigation,
  route,
}) => {
  const insets = useSafeAreaInsets();
  const user = useVendorAuthStore((s) => s.user);
  const activeVendor = useVendorAuthStore((s) => s.activeVendor);

  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  const [promoBalance, setPromoBalance] = useState(0);
  const [activeSub, setActiveSub] = useState<VendorActiveSubscriptionResponse | null>(null);
  const [plans, setPlans] = useState<VendorSubscriptionPlan[]>(FALLBACK_PLANS);
  const [selectedPlanId, setSelectedPlanId] = useState<string>(FALLBACK_PLANS[0].id);
  const [history, setHistory] = useState<VendorSubscriptionRecord[]>([]);
  const [historyPage, setHistoryPage] = useState(1);
  const [liveRemaining, setLiveRemaining] = useState<string>('');

  // Promo Balance apply toggle
  const [usePromoBalance, setUsePromoBalance] = useState(false);
  const [displayedPrices, setDisplayedPrices] = useState<Record<string, number>>({});
  const [isPriceAnimating, setIsPriceAnimating] = useState(false);
  const animIntervalRef = useRef<any>(null);

  // Payment & reconciliation state
  const [paying, setPaying] = useState(false);
  const payingRef = useRef(false);
  const hasCompletedRef = useRef(false);
  const activeOrderIdRef = useRef<string | null>(null);
  const awaitingExternalUpiReturnRef = useRef(false);
  const appLeftForegroundRef = useRef(false);
  const paymentStartTimeRef = useRef<number>(0);
  const pollTimerRef = useRef<any>(null);
  const isPollingRef = useRef(false);

  // Promo redeem in-tree animated overlay (direct Android IMM keyboard focus without native Dialog blocking)
  const [showPromoModal, setShowPromoModal] = useState(false);
  const [promoCodeInput, setPromoCodeInput] = useState('');
  const [promoError, setPromoError] = useState<string | null>(null);
  const [redeemingPromo, setRedeemingPromo] = useState(false);
  const [keyboardHeight, setKeyboardHeight] = useState(0);
  const promoInputRef = useRef<TextInput>(null);
  const promoModalFadeAnim = useRef(new Animated.Value(0)).current;
  const promoModalScaleAnim = useRef(new Animated.Value(0.92)).current;

  const handleOpenPromoModal = useCallback(() => {
    setPromoError(null);
    setPromoCodeInput('');
    setShowPromoModal(true);
    promoModalFadeAnim.setValue(0);
    promoModalScaleAnim.setValue(0.92);
    Animated.parallel([
      Animated.timing(promoModalFadeAnim, {
        toValue: 1,
        duration: 180,
        easing: Easing.out(Easing.ease),
        useNativeDriver: true,
      }),
      Animated.spring(promoModalScaleAnim, {
        toValue: 1,
        friction: 8,
        tension: 65,
        useNativeDriver: true,
      }),
    ]).start();

    requestAnimationFrame(() => {
      promoInputRef.current?.focus();
    });
    setTimeout(() => {
      promoInputRef.current?.focus();
    }, 45);
    setTimeout(() => {
      promoInputRef.current?.focus();
    }, 130);
  }, [promoModalFadeAnim, promoModalScaleAnim]);

  const handleClosePromoModal = useCallback(() => {
    Keyboard.dismiss();
    Animated.parallel([
      Animated.timing(promoModalFadeAnim, {
        toValue: 0,
        duration: 140,
        easing: Easing.in(Easing.ease),
        useNativeDriver: true,
      }),
      Animated.timing(promoModalScaleAnim, {
        toValue: 0.92,
        duration: 140,
        useNativeDriver: true,
      }),
    ]).start(() => {
      setShowPromoModal(false);
      setPromoCodeInput('');
      setPromoError(null);
    });
  }, [promoModalFadeAnim, promoModalScaleAnim]);

  useEffect(() => {
    if (!showPromoModal) return;
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      handleClosePromoModal();
      return true;
    });
    return () => sub.remove();
  }, [showPromoModal, handleClosePromoModal]);

  useEffect(() => {
    const showEvent = Platform.OS === 'ios' ? 'keyboardWillShow' : 'keyboardDidShow';
    const hideEvent = Platform.OS === 'ios' ? 'keyboardWillHide' : 'keyboardDidHide';
    const showSub = Keyboard.addListener(showEvent, (e) => {
      setKeyboardHeight(e.endCoordinates?.height || 0);
    });
    const hideSub = Keyboard.addListener(hideEvent, () => {
      setKeyboardHeight(0);
    });
    return () => {
      showSub.remove();
      hideSub.remove();
    };
  }, []);

  // Descending progress bar toast (4s) — matches Ridus Recharge & Cancellation toast
  const [toast, setToast] = useState<{
    title: string;
    subtitle: string;
    tone: 'brand' | 'danger' | 'success';
  } | null>(null);
  const toastSlideAnim = useRef(new Animated.Value(80)).current;
  const toastOpacityAnim = useRef(new Animated.Value(0)).current;
  const toastProgressAnim = useRef(new Animated.Value(1)).current;
  const toastTimeoutRef = useRef<any>(null);

  // Highlight glow when routed from Store Online toggle
  const buttonScaleAnim = useRef(new Animated.Value(1)).current;

  // Celebratory ribbons on promo applied / recharge success
  const [celebrationKey, setCelebrationKey] = useState(0);
  const celebrationTimerRef = useRef<any>(null);

  const triggerCelebration = useCallback(() => {
    if (celebrationTimerRef.current) clearTimeout(celebrationTimerRef.current);
    setCelebrationKey((k) => k + 1);
    celebrationTimerRef.current = setTimeout(() => {
      setCelebrationKey(0);
    }, 4500);
  }, []);

  useEffect(() => {
    return () => {
      if (celebrationTimerRef.current) clearTimeout(celebrationTimerRef.current);
    };
  }, []);

  const dismissToast = useCallback(() => {
    if (toastTimeoutRef.current) clearTimeout(toastTimeoutRef.current);
    Animated.parallel([
      Animated.timing(toastSlideAnim, { toValue: 80, duration: 240, useNativeDriver: true }),
      Animated.timing(toastOpacityAnim, { toValue: 0, duration: 200, useNativeDriver: true }),
    ]).start(() => setToast(null));
  }, [toastOpacityAnim, toastSlideAnim]);

  const showToastNotice = useCallback(
    (title: string, subtitle: string, tone: 'brand' | 'danger' | 'success' = 'brand') => {
      if (toastTimeoutRef.current) clearTimeout(toastTimeoutRef.current);
      setToast({ title, subtitle, tone });
      toastSlideAnim.setValue(80);
      toastOpacityAnim.setValue(0);
      toastProgressAnim.setValue(1);

      Animated.parallel([
        Animated.spring(toastSlideAnim, { toValue: 0, friction: 8, tension: 65, useNativeDriver: true }),
        Animated.timing(toastOpacityAnim, { toValue: 1, duration: 200, useNativeDriver: true }),
      ]).start();

      Animated.timing(toastProgressAnim, {
        toValue: 0,
        duration: 4000,
        easing: Easing.linear,
        useNativeDriver: false,
      }).start();

      toastTimeoutRef.current = setTimeout(() => {
        dismissToast();
      }, 4000);
    },
    [dismissToast, toastOpacityAnim, toastProgressAnim, toastSlideAnim]
  );

  const loadData = useCallback(async () => {
    try {
      const vid = activeVendor?.id;
      const [plansRes, activeRes, historyRes, balRes] = await Promise.all([
        dusmintApi.getVendorSubscriptionPlans().catch(() => null),
        dusmintApi.getVendorActiveSubscription(vid).catch(() => null),
        dusmintApi.getVendorSubscriptionHistory(vid).catch(() => null),
        dusmintApi.getVendorPromoBalance(vid).catch(() => null),
      ]);

      const fetchedPlans =
        plansRes?.plans && plansRes.plans.length > 0 ? plansRes.plans : FALLBACK_PLANS;
      setPlans(fetchedPlans);

      setSelectedPlanId((prev) =>
        fetchedPlans.some((p) => p.id === prev) ? prev : fetchedPlans[0].id
      );

      const fetchedBalance = Number(balRes?.balance || 0);
      const shouldAutoApply = fetchedBalance >= 1;
      const initialPrices: Record<string, number> = {};
      fetchedPlans.forEach((p) => {
        const rawPrice = Math.round(p.price / 100);
        const discount = shouldAutoApply ? Math.min(rawPrice, fetchedBalance) : 0;
        initialPrices[p.id] = Math.max(0, rawPrice - discount);
      });
      setPromoBalance(fetchedBalance);
      setUsePromoBalance(shouldAutoApply);
      setDisplayedPrices(initialPrices);

      if (activeRes?.active && activeRes.subscription) {
        setActiveSub(activeRes);
        setLiveRemaining(
          formatContinuousRemaining(activeRes.subscription.expires_at) ||
            activeRes.formatted_remaining ||
            'Active'
        );
      } else {
        setActiveSub(null);
        setLiveRemaining('');
        if (activeRes && activeRes.active === false && useVendorAuthStore.getState().isStoreOpen) {
          useVendorAuthStore.getState().setStoreOpen(false);
        }
      }

      setHistory(historyRes?.history || []);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [activeVendor?.id]);

  // Continuous countdown tick every 15s (never stops on online/offline toggle)
  useEffect(() => {
    if (!activeSub?.active || !activeSub.subscription?.expires_at) {
      setLiveRemaining('');
      return;
    }
    const updateTick = () => {
      const expiresAt = activeSub.subscription?.expires_at;
      const formatted = formatContinuousRemaining(expiresAt);
      setLiveRemaining(formatted);
      if (formatted === 'Expired') {
        loadData();
      }
    };
    updateTick();
    const timer = setInterval(updateTick, 15000);
    return () => clearInterval(timer);
  }, [activeSub, loadData]);

  useFocusEffect(
    useCallback(() => {
      loadData();

      if (route?.params?.showRechargeRequired) {
        navigation.setParams?.({ showRechargeRequired: undefined });
        showToastNotice(
          'Recharge Required',
          'Buy a Daily ₹9 or Monthly ₹199 pack to go online',
          'brand'
        );
        Animated.sequence([
          Animated.timing(buttonScaleAnim, { toValue: 1.03, duration: 180, useNativeDriver: true }),
          Animated.timing(buttonScaleAnim, { toValue: 1, duration: 220, useNativeDriver: true }),
        ]).start();
      }
    }, [loadData, navigation, route?.params?.showRechargeRequired, showToastNotice, buttonScaleAnim])
  );

  // Lock Android Back button briefly while verifying payment
  useEffect(() => {
    const backAction = () => {
      if (paying) {
        showToastNotice('Verifying Payment', 'Please wait a moment while we confirm your payment.', 'brand');
        return true;
      }
      return false;
    };
    const sub = BackHandler.addEventListener('hardwareBackPress', backAction);
    return () => sub.remove();
  }, [paying, showToastNotice]);

  const stopPolling = useCallback(() => {
    isPollingRef.current = false;
    if (pollTimerRef.current) {
      clearTimeout(pollTimerRef.current);
      pollTimerRef.current = null;
    }
  }, []);

  const handlePaymentCancel = useCallback(() => {
    stopPolling();
    awaitingExternalUpiReturnRef.current = false;
    activeOrderIdRef.current = null;
    setPaying(false);
    payingRef.current = false;
    showToastNotice(
      'Payment Cancelled',
      'Payment did not go through. No amount was charged.',
      'danger'
    );
  }, [stopPolling, showToastNotice]);

  const completeRechargeSuccess = useCallback(() => {
    if (hasCompletedRef.current) return;
    hasCompletedRef.current = true;
    stopPolling();
    awaitingExternalUpiReturnRef.current = false;
    activeOrderIdRef.current = null;
    setPaying(false);
    payingRef.current = false;
    loadData();
    triggerCelebration();
    showToastNotice(
      'Pack Activated!',
      'Your shop pack is now live. You can toggle Online anytime.',
      'success'
    );
  }, [loadData, showToastNotice, stopPolling, triggerCelebration]);

  const reconcilePaymentStatus = useCallback(async () => {
    if (hasCompletedRef.current) return true;
    try {
      const orderId = activeOrderIdRef.current;
      const res = await dusmintApi
        .checkVendorSubscriptionOrderStatus({
          vendorId: activeVendor?.id,
          order_id: orderId || undefined,
          razorpay_order_id: orderId || undefined,
        })
        .catch(() => null);

      if (res?.active) {
        if (!orderId || res.subscription?.razorpay_order_id === orderId) {
          completeRechargeSuccess();
          return true;
        }
      }
    } catch {}
    return false;
  }, [activeVendor?.id, completeRechargeSuccess]);

  const startStatusPolling = useCallback(
    (orderId?: string) => {
      stopPolling();
      if (orderId) activeOrderIdRef.current = orderId;
      isPollingRef.current = true;
      let attempts = 0;
      const maxAttempts = 10;

      const runPoll = async () => {
        if (!isPollingRef.current || hasCompletedRef.current) return;
        attempts++;
        const isDone = await reconcilePaymentStatus();
        if (!isPollingRef.current || hasCompletedRef.current) return;

        if (isDone) {
          stopPolling();
          return;
        }

        if (attempts >= maxAttempts) {
          stopPolling();
          setPaying(false);
          payingRef.current = false;
          loadData().catch(() => {});
          showToastNotice(
            'Verification Pending',
            'If amount was deducted, pull down to refresh in a few seconds.',
            'brand'
          );
          return;
        }

        if (isPollingRef.current) {
          pollTimerRef.current = setTimeout(runPoll, 2000);
        }
      };

      runPoll();
    },
    [loadData, reconcilePaymentStatus, showToastNotice, stopPolling]
  );

  // Payment lifecycle listeners (DeviceEventEmitter, AppState, Linking) matching Ridus recharge.tsx
  useEffect(() => {
    const successSub = DeviceEventEmitter.addListener('Razorpay::PAYMENT_SUCCESS', async (data: any) => {
      if (hasCompletedRef.current) return;
      if (data?.razorpay_order_id && data?.razorpay_payment_id && data?.razorpay_signature) {
        try {
          const verifyRes = await dusmintApi.verifyVendorSubscriptionPayment({
            vendorId: activeVendor?.id,
            razorpay_order_id: data.razorpay_order_id,
            razorpay_payment_id: data.razorpay_payment_id,
            razorpay_signature: data.razorpay_signature,
          });
          if (verifyRes?.success) {
            completeRechargeSuccess();
            return;
          }
        } catch {}
      }
      if (!hasCompletedRef.current && activeOrderIdRef.current) {
        startStatusPolling(activeOrderIdRef.current);
      }
    });

    const errorSub = DeviceEventEmitter.addListener('Razorpay::PAYMENT_ERROR', () => {
      setTimeout(() => {
        if (hasCompletedRef.current || !payingRef.current) return;
        if (AppState.currentState === 'active' && !appLeftForegroundRef.current) {
          if (activeOrderIdRef.current) {
            startStatusPolling(activeOrderIdRef.current);
          } else {
            handlePaymentCancel();
          }
        } else {
          awaitingExternalUpiReturnRef.current = true;
        }
      }, 350);
    });

    const handleAppStateChange = (nextState: string) => {
      if (nextState === 'background' || nextState === 'inactive') {
        if ((payingRef.current || activeOrderIdRef.current) && !hasCompletedRef.current) {
          appLeftForegroundRef.current = true;
          awaitingExternalUpiReturnRef.current = true;
        }
        return;
      }

      if (nextState === 'active') {
        const timeSincePay = Date.now() - paymentStartTimeRef.current;
        if (
          (appLeftForegroundRef.current || awaitingExternalUpiReturnRef.current) &&
          (payingRef.current || activeOrderIdRef.current) &&
          timeSincePay < 180000
        ) {
          appLeftForegroundRef.current = false;
          awaitingExternalUpiReturnRef.current = false;
          payingRef.current = true;
          setPaying(true);
          startStatusPolling(activeOrderIdRef.current || undefined);
        } else if (!hasCompletedRef.current && timeSincePay > 15000 && !payingRef.current) {
          setPaying(false);
        }
      }
    };

    const handleDeepLink = () => {
      const timeSincePay = Date.now() - paymentStartTimeRef.current;
      if (
        (awaitingExternalUpiReturnRef.current || payingRef.current || activeOrderIdRef.current) &&
        timeSincePay < 180000
      ) {
        awaitingExternalUpiReturnRef.current = false;
        payingRef.current = true;
        setPaying(true);
        startStatusPolling(activeOrderIdRef.current || undefined);
      }
    };

    const appStateSub = AppState.addEventListener('change', handleAppStateChange);
    const linkSub = Linking.addEventListener('url', handleDeepLink);

    return () => {
      successSub.remove();
      errorSub.remove();
      appStateSub.remove();
      linkSub.remove();
      stopPolling();
    };
  }, [activeVendor?.id, completeRechargeSuccess, handlePaymentCancel, startStatusPolling, stopPolling]);

  const handleTogglePromoBalance = (newVal: boolean) => {
    if (isPriceAnimating || paying) return;
    setUsePromoBalance(newVal);

    if (animIntervalRef.current) clearInterval(animIntervalRef.current);

    const startPrices: Record<string, number> = {};
    const targetPrices: Record<string, number> = {};

    plans.forEach((p) => {
      const rawPrice = Math.round(p.price / 100);
      const startVal = displayedPrices[p.id] !== undefined ? displayedPrices[p.id] : rawPrice;
      const discount = newVal && promoBalance >= 1 ? Math.min(rawPrice, promoBalance) : 0;
      startPrices[p.id] = startVal;
      targetPrices[p.id] = Math.max(0, rawPrice - discount);
    });

    setIsPriceAnimating(true);
    const totalSteps = 20;
    let currentStep = 0;

    animIntervalRef.current = setInterval(() => {
      currentStep++;
      const progress = Math.min(1, currentStep / totalSteps);
      const eased = 1 - Math.pow(1 - progress, 2);
      const nextPrices: Record<string, number> = {};
      plans.forEach((p) => {
        nextPrices[p.id] = Math.round(
          startPrices[p.id] + (targetPrices[p.id] - startPrices[p.id]) * eased
        );
      });
      setDisplayedPrices(nextPrices);
      if (currentStep >= totalSteps) {
        clearInterval(animIntervalRef.current);
        animIntervalRef.current = null;
        setDisplayedPrices(targetPrices);
        setIsPriceAnimating(false);
      }
    }, 25);
  };

  const selectedPlan = plans.find((p) => p.id === selectedPlanId) || plans[0];
  const rawPriceRs = selectedPlan ? Math.round(selectedPlan.price / 100) : 0;
  const appliedDiscountRs = usePromoBalance && promoBalance >= 1 ? Math.min(rawPriceRs, promoBalance) : 0;
  const finalPayableRs = Math.max(0, rawPriceRs - appliedDiscountRs);
  const displayedFinalPayable =
    displayedPrices[selectedPlan?.id] !== undefined ? displayedPrices[selectedPlan.id] : finalPayableRs;

  const handleProceedToPay = async () => {
    if (!selectedPlan || paying) return;

    hasCompletedRef.current = false;
    awaitingExternalUpiReturnRef.current = false;
    appLeftForegroundRef.current = false;
    payingRef.current = true;
    paymentStartTimeRef.current = Date.now();
    setPaying(true);

    try {
      const orderRes = await dusmintApi.createVendorSubscriptionOrder({
        vendorId: activeVendor?.id,
        plan_id: selectedPlan.id,
        use_promo_balance: usePromoBalance,
      });

      if (orderRes?.free_activated) {
        completeRechargeSuccess();
        return;
      }

      if (!orderRes?.order_id) {
        throw new Error(orderRes?.error || 'Failed to create recharge order.');
      }

      activeOrderIdRef.current = orderRes.order_id;

      const RazorpayCheckout = getRazorpayCheckout();
      if (!RazorpayCheckout?.open) {
        setPaying(false);
        payingRef.current = false;
        showToastNotice(
          'Rebuild Required',
          'Razorpay native checkout needs a fresh Android rebuild to open UPI payment.',
          'danger'
        );
        return;
      }

      let rawPhone = activeVendor?.owner_phone || user?.phone || '';
      let cleanPhone = rawPhone.replace(/\D/g, '');
      if (cleanPhone.length > 10) cleanPhone = cleanPhone.slice(-10);
      const isValidPhone = cleanPhone.length === 10 && /^[6-9]\d{9}$/.test(cleanPhone);
      const shopOwnerName = (activeVendor?.owner_name || activeVendor?.name || user?.fullName || 'DusMint Partner').replace(/["\\]/g, '');

      const options: any = {
        description: `DusMint ${selectedPlan.name}`,
        currency: orderRes.currency || 'INR',
        key: orderRes.razorpay_key_id,
        amount: orderRes.amount,
        order_id: orderRes.order_id,
        name: 'DusMint Partner',
        prefill: {
          contact: isValidPhone ? cleanPhone : undefined,
          email: isValidPhone ? `${cleanPhone}@dusmint.app` : undefined,
          name: shopOwnerName,
        },
        theme: { color: '#047A36' },
        retry: { enabled: false, max_count: 0 },
        modal: { confirm_close: false, backdropclose: true },
        send_sms_hash: false,
      };

      RazorpayCheckout.open(options)
        .then(async (data: any) => {
          if (hasCompletedRef.current) return;
          if (data?.razorpay_order_id && data?.razorpay_payment_id && data?.razorpay_signature) {
            try {
              const verifyRes = await dusmintApi.verifyVendorSubscriptionPayment({
                vendorId: activeVendor?.id,
                razorpay_order_id: data.razorpay_order_id,
                razorpay_payment_id: data.razorpay_payment_id,
                razorpay_signature: data.razorpay_signature,
              });
              if (verifyRes?.success) {
                completeRechargeSuccess();
                return;
              }
            } catch {}
          }
          if (!hasCompletedRef.current) {
            startStatusPolling(activeOrderIdRef.current || undefined);
          }
        })
        .catch(() => {
          setTimeout(() => {
            if (hasCompletedRef.current || !payingRef.current) return;
            if (AppState.currentState === 'active' && !appLeftForegroundRef.current) {
              if (activeOrderIdRef.current) {
                startStatusPolling(activeOrderIdRef.current);
              } else {
                handlePaymentCancel();
              }
            } else {
              awaitingExternalUpiReturnRef.current = true;
            }
          }, 350);
        });
    } catch {
      handlePaymentCancel();
    }
  };

  const handleRedeemPromo = async () => {
    const clean = promoCodeInput.trim().toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 6);
    if (redeemingPromo) return;
    if (!/^[A-Z0-9]{6}$/.test(clean)) {
      setPromoError('Enter exact 6 letters & numbers (e.g. DUS009).');
      return;
    }
    setPromoError(null);
    setRedeemingPromo(true);
    try {
      const res = await dusmintApi.redeemVendorPromoCode(clean, activeVendor?.id);
      if (res?.success) {
        Keyboard.dismiss();
        setShowPromoModal(false);
        setPromoCodeInput('');
        await loadData();
        const isDeduction = res?.type === 'credit' && Number(res?.amount ?? 0) < 0;
        if (!isDeduction) {
          triggerCelebration();
        }
        showToastNotice(
          isDeduction ? 'Balance Updated' : 'Promo Applied!',
          res.message || 'Promo benefit added to your account.',
          isDeduction ? 'brand' : 'success'
        );
      } else {
        setPromoError(res?.error || 'Invalid promo code.');
      }
    } catch (err: any) {
      setPromoError(
        err?.response?.data?.error ||
          err?.response?.data?.message ||
          'Invalid promo code. Please check and try again.'
      );
    } finally {
      setRedeemingPromo(false);
    }
  };

  const totalHistoryPages = Math.max(1, Math.ceil(history.length / ITEMS_PER_PAGE));
  const currentHistoryPage = Math.min(Math.max(1, historyPage), totalHistoryPages);
  const startIndex = (currentHistoryPage - 1) * ITEMS_PER_PAGE;
  const paginatedHistory = history.slice(startIndex, startIndex + ITEMS_PER_PAGE);

  const progressWidth = toastProgressAnim.interpolate({
    inputRange: [0, 1],
    outputRange: ['0%', '100%'],
  });

  const isPassActive = Boolean(activeSub?.active && activeSub.subscription);

  return (
    <SafeAreaView style={styles.container} edges={['top']}>
      <StatusBar barStyle="dark-content" />

      {/* Soft Green Gradient Accent Header Background */}
      <View style={StyleSheet.absoluteFill} pointerEvents="none">
        <Svg width="100%" height={260}>
          <Defs>
            <SvgGradient id="rechargeAccentGrad" x1="0" y1="0" x2="0" y2="1">
              <Stop offset="0%" stopColor="#E8F5EC" />
              <Stop offset="100%" stopColor="#FFFFFF" />
            </SvgGradient>
          </Defs>
          <Rect width="100%" height={260} fill="url(#rechargeAccentGrad)" />
        </Svg>
      </View>

      <ScrollView
        contentContainerStyle={[styles.scrollContent, { paddingBottom: insets.bottom + 110 }]}
        showsVerticalScrollIndicator={false}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={() => {
              setRefreshing(true);
              loadData();
            }}
            colors={['#047A36']}
          />
        }
      >
        {/* Header with Top-Corner Status Badge */}
        <View style={styles.headerRow}>
          <Text style={styles.screenTitle}>Recharge</Text>
          {!loading &&
            (isPassActive ? (
              <View style={styles.headerActivePill}>
                <GlowingStatusDot active={true} />
                <Text style={styles.headerActivePillText}>{liveRemaining || 'ACTIVE'}</Text>
              </View>
            ) : (
              <View style={styles.offlineBadge}>
                <Text style={styles.offlineBadgeText}>INACTIVE</Text>
              </View>
            ))}
        </View>

        {loading ? (
          <View style={styles.loadingWrap}>
            <ActivityIndicator size="large" color="#047A36" />
          </View>
        ) : (
          <>
            {/* 1. Unified Promo Credits Card (merges Balance + Apply Code + Toggle into 1 clean block) */}
            <View style={styles.walletCard}>
              <View style={styles.rowBetween}>
                <View style={styles.walletLeft}>
                  <Text style={styles.walletLabel}>Promo Credits</Text>
                  <Text style={styles.walletAmount}>{formatRupeeClean(promoBalance)}</Text>
                </View>

                <TouchableOpacity
                  activeOpacity={0.85}
                  onPress={handleOpenPromoModal}
                  style={styles.applyPromoBtn}
                >
                  <Ionicons name="pricetag-outline" size={14} color="#047A36" style={{ marginRight: 5 }} />
                  <Text style={styles.applyPromoText}>Promo Code</Text>
                </TouchableOpacity>
              </View>

              {promoBalance >= 1 && (
                <View style={styles.walletToggleRow}>
                  <View style={styles.walletToggleLeft}>
                    <Ionicons
                      name="gift-outline"
                      size={16}
                      color={usePromoBalance ? '#047A36' : '#64748B'}
                      style={{ marginRight: 8 }}
                    />
                    <Text
                      style={[
                        styles.walletToggleText,
                        usePromoBalance && styles.walletToggleTextActive,
                      ]}
                      numberOfLines={1}
                    >
                      {usePromoBalance
                        ? `Using ₹${appliedDiscountRs} on this pack`
                        : 'Use promo credit on pack'}
                    </Text>
                  </View>

                  <ModernToggleSwitch
                    value={usePromoBalance}
                    disabled={isPriceAnimating || paying}
                    onValueChange={handleTogglePromoBalance}
                  />
                </View>
              )}
            </View>

            {/* 2. Choose Pack (Side-by-Side 2-Column Comparison Grid) */}
            <Text style={styles.sectionTitle}>Choose Pack</Text>

            <View style={styles.plansSection}>
              <View style={styles.plansGrid}>
                {plans.map((plan) => {
                  const isSelected = selectedPlanId === plan.id;
                  const originalRs = Math.round(plan.original_price / 100);
                  const currentPrice =
                    displayedPrices[plan.id] !== undefined
                      ? displayedPrices[plan.id]
                      : Math.round(plan.price / 100);
                  const isBestValue = plan.badge === 'best_value';

                  return (
                    <TouchableOpacity
                      key={plan.id}
                      onPress={() => setSelectedPlanId(plan.id)}
                      activeOpacity={0.86}
                      style={[
                        styles.planGridCard,
                        isSelected ? styles.planCardSelected : styles.planCardDefault,
                      ]}
                    >
                      {isBestValue && (
                        <View style={styles.bestValueFloatingTag}>
                          <Text style={styles.bestValueFloatingText}>{"BEST\u00A0VALUE"}</Text>
                        </View>
                      )}

                      <View style={styles.planGridTopRow}>
                        <Text
                          style={[
                            styles.planTitle,
                            { color: isSelected ? '#047A36' : '#0F172A' },
                          ]}
                          numberOfLines={1}
                        >
                          {formatCompactPlanTitle(plan.name)}
                        </Text>

                        {isSelected ? (
                          <View style={styles.radioSelectedCheck}>
                            <Ionicons name="checkmark" size={12} color="#FFFFFF" />
                          </View>
                        ) : (
                          <View style={styles.radioUnselectedRing} />
                        )}
                      </View>

                      <Text style={styles.planDurationSub}>
                        {plan.duration_hours >= 720
                          ? '30 Days'
                          : `${plan.duration_hours} Hours`}
                      </Text>

                      <View style={styles.planPriceRow}>
                        <Text
                          style={[
                            styles.planPriceText,
                            { color: isSelected ? '#047A36' : '#0F172A' },
                          ]}
                        >
                          ₹{currentPrice}
                        </Text>
                        {originalRs > currentPrice && (
                          <Text style={styles.planStrikeText}>₹{originalRs}</Text>
                        )}
                      </View>

                      {plan.discount_label ? (
                        <Text style={styles.planSaveInlineText}>
                          Save {plan.discount_label.replace(/\s*off/i, '')}
                        </Text>
                      ) : null}
                    </TouchableOpacity>
                  );
                })}
              </View>

              <Animated.View style={{ transform: [{ scale: buttonScaleAnim }], marginTop: 14 }}>
                <TouchableOpacity
                  activeOpacity={0.88}
                  disabled={paying || !selectedPlan}
                  onPress={handleProceedToPay}
                  style={[styles.payCtaBtn, paying && { opacity: 0.75 }]}
                >
                  {paying ? (
                    <View style={styles.rowCenter}>
                      <ActivityIndicator size="small" color="#FFFFFF" style={{ marginRight: 8 }} />
                      <Text style={styles.payCtaText}>Processing...</Text>
                    </View>
                  ) : (
                    <Text style={styles.payCtaText}>
                      {displayedFinalPayable <= 0
                        ? `Activate ${selectedPlan?.name || 'Pack'} • Free`
                        : isPassActive
                        ? `Extend ${selectedPlan?.name || 'Pack'} • ₹${displayedFinalPayable}`
                        : `Pay ₹${displayedFinalPayable} • ${selectedPlan?.name || 'Pack'}`}
                    </Text>
                  )}
                </TouchableOpacity>
              </Animated.View>
            </View>

            {/* 3. Clean Grouped Recharge History */}
            <View style={styles.historyHeaderRow}>
              <Text style={styles.sectionTitleNoMargin}>Recent Recharges</Text>
              {history.length > ITEMS_PER_PAGE && (
                <Text style={styles.historyCountText}>
                  {startIndex + 1}–{Math.min(startIndex + ITEMS_PER_PAGE, history.length)} of{' '}
                  {history.length}
                </Text>
              )}
            </View>

            {history.length === 0 ? (
              <View style={styles.emptyHistoryCard}>
                <Ionicons name="receipt-outline" size={24} color="#94A3B8" style={{ marginBottom: 6 }} />
                <Text style={styles.emptyHistoryTitle}>No recharges yet</Text>
                <Text style={styles.emptyHistorySub}>
                  Your activated packs will appear here.
                </Text>
              </View>
            ) : (
              <>
                <View style={styles.historyGroupCard}>
                  {paginatedHistory.map((item, idx) => {
                    const isExpiredNow =
                      item.status === 'active' &&
                      item.expires_at &&
                      Date.now() >= new Date(item.expires_at).getTime();
                    const displayStatus = isExpiredNow ? 'expired' : item.status;
                    const isAct = displayStatus === 'active';
                    const isFail = displayStatus === 'failed';
                    const priceRs =
                      item.amount_paid > 0 ? `₹${(item.amount_paid / 100).toFixed(0)}` : 'Free';
                    const statusLabel =
                      isAct ? 'Active' : isFail ? 'Failed' : 'Expired';

                    return (
                      <View
                        key={item.id}
                        style={[
                          styles.historyRowItem,
                          idx < paginatedHistory.length - 1 && styles.historyRowDivider,
                        ]}
                      >
                        <View style={styles.historyLeftRow}>
                          <View
                            style={[
                              styles.historyIconBox,
                              isFail ? styles.historyIconFail : styles.historyIconBrand,
                            ]}
                          >
                            <Ionicons
                              name={isFail ? 'alert-circle-outline' : 'flash-outline'}
                              size={16}
                              color={isFail ? '#DC2626' : '#047A36'}
                            />
                          </View>
                          <View style={{ flex: 1 }}>
                            <Text style={styles.historyPlanName} numberOfLines={1}>
                              {item.plan_name}
                            </Text>
                            <Text style={styles.historyDate}>{formatHistoryDate(item.created_at)}</Text>
                          </View>
                        </View>

                        <View style={{ alignItems: 'flex-end' }}>
                          <Text style={styles.historyAmount}>{priceRs}</Text>
                          <View style={styles.historyStatusInline}>
                            <View
                              style={[
                                styles.historyStatusDot,
                                {
                                  backgroundColor: isAct
                                    ? '#16A34A'
                                    : isFail
                                    ? '#DC2626'
                                    : '#94A3B8',
                                },
                              ]}
                            />
                            <Text
                              style={[
                                styles.historyStatusLabel,
                                {
                                  color: isAct ? '#15803D' : isFail ? '#DC2626' : '#64748B',
                                },
                              ]}
                            >
                              {statusLabel}
                            </Text>
                          </View>
                        </View>
                      </View>
                    );
                  })}
                </View>

                {totalHistoryPages > 1 && (
                  <View style={styles.paginationRow}>
                    <TouchableOpacity
                      activeOpacity={0.8}
                      disabled={currentHistoryPage === 1}
                      onPress={() => setHistoryPage((p) => Math.max(1, p - 1))}
                      style={[
                        styles.pageBtn,
                        currentHistoryPage === 1 && styles.pageBtnDisabled,
                      ]}
                    >
                      <Ionicons
                        name="chevron-back"
                        size={14}
                        color={currentHistoryPage === 1 ? '#94A3B8' : '#0F172A'}
                      />
                      <Text
                        style={[
                          styles.pageBtnText,
                          currentHistoryPage === 1 && { color: '#94A3B8' },
                        ]}
                      >
                        Previous
                      </Text>
                    </TouchableOpacity>

                    <View style={styles.pagePillsRow}>
                      {Array.from({ length: Math.min(totalHistoryPages, 5) }).map((_, i) => {
                        const pageNum =
                          totalHistoryPages <= 5
                            ? i + 1
                            : Math.max(
                                1,
                                Math.min(totalHistoryPages - 4, currentHistoryPage - 2)
                              ) + i;
                        const isCurr = pageNum === currentHistoryPage;
                        return (
                          <TouchableOpacity
                            key={pageNum}
                            onPress={() => setHistoryPage(pageNum)}
                            activeOpacity={0.8}
                            style={[styles.pagePill, isCurr && styles.pagePillActive]}
                          >
                            <Text style={[styles.pagePillText, isCurr && styles.pagePillTextActive]}>
                              {pageNum}
                            </Text>
                          </TouchableOpacity>
                        );
                      })}
                    </View>

                    <TouchableOpacity
                      activeOpacity={0.8}
                      disabled={currentHistoryPage === totalHistoryPages}
                      onPress={() => setHistoryPage((p) => Math.min(totalHistoryPages, p + 1))}
                      style={[
                        styles.pageBtn,
                        currentHistoryPage === totalHistoryPages && styles.pageBtnDisabled,
                      ]}
                    >
                      <Text
                        style={[
                          styles.pageBtnText,
                          currentHistoryPage === totalHistoryPages && { color: '#94A3B8' },
                        ]}
                      >
                        Next
                      </Text>
                      <Ionicons
                        name="chevron-forward"
                        size={14}
                        color={currentHistoryPage === totalHistoryPages ? '#94A3B8' : '#0F172A'}
                      />
                    </TouchableOpacity>
                  </View>
                )}
              </>
            )}
          </>
        )}
      </ScrollView>

      {/* Descending Timer Floating Toast Notice (positioned directly above bottom nav) */}
      {toast && (
        <Animated.View
          style={[
            styles.toastWrapper,
            {
              bottom: 40,
              opacity: toastOpacityAnim,
              transform: [{ translateY: toastSlideAnim }],
            },
          ]}
        >
          <View
            style={[
              styles.toastBox,
              {
                borderColor:
                  toast.tone === 'danger'
                    ? '#FECACA'
                    : toast.tone === 'success'
                    ? '#BBF7D0'
                    : '#BBF7D0',
              },
            ]}
          >
            <View style={styles.toastInnerRow}>
              <View
                style={[
                  styles.toastIconCircle,
                  {
                    backgroundColor:
                      toast.tone === 'danger' ? '#FEF2F2' : '#ECFDF5',
                  },
                ]}
              >
                <Ionicons
                  name={
                    toast.tone === 'danger'
                      ? 'close-circle-outline'
                      : toast.tone === 'success'
                      ? 'checkmark-circle-outline'
                      : 'flash-outline'
                  }
                  size={20}
                  color={toast.tone === 'danger' ? '#DC2626' : '#047A36'}
                />
              </View>

              <View style={{ flex: 1, paddingRight: 8 }}>
                <Text style={styles.toastTitle}>{toast.title}</Text>
                <Text style={styles.toastSubtitle}>{toast.subtitle}</Text>
              </View>

              <TouchableOpacity onPress={dismissToast} style={styles.toastCloseBtn}>
                <Ionicons name="close" size={15} color="#64748B" />
              </TouchableOpacity>
            </View>

            <View style={styles.toastProgressTrack}>
              <Animated.View
                style={{
                  height: '100%',
                  width: progressWidth,
                  backgroundColor: toast.tone === 'danger' ? '#DC2626' : '#047A36',
                }}
              />
            </View>
          </View>
        </Animated.View>
      )}

      {/* Apply Promo Code In-Tree Overlay (Direct Android keyboard auto-open, strictly 6 alphanumeric chars) */}
      {showPromoModal && (
        <Animated.View
          style={[
            StyleSheet.absoluteFillObject,
            styles.promoOverlayRoot,
            { opacity: promoModalFadeAnim },
          ]}
        >
          <KeyboardAvoidingView
            behavior={Platform.OS === 'ios' ? 'padding' : undefined}
            style={{ flex: 1 }}
          >
            <TouchableWithoutFeedback onPress={handleClosePromoModal}>
              <View
                style={[
                  styles.modalBackdrop,
                  {
                    justifyContent: keyboardHeight > 0 ? 'flex-end' : 'center',
                    paddingBottom: keyboardHeight > 0 ? keyboardHeight + 16 : 60,
                  },
                ]}
              >
                <TouchableWithoutFeedback>
                  <Animated.View
                    style={[
                      styles.modalCard,
                      { transform: [{ scale: promoModalScaleAnim }] },
                    ]}
                  >
                    <View style={styles.rowBetween}>
                      <Text style={styles.modalTitle}>Apply Promo Code</Text>
                      <TouchableOpacity onPress={handleClosePromoModal} style={styles.toastCloseBtn}>
                        <Ionicons name="close" size={18} color="#475569" />
                      </TouchableOpacity>
                    </View>
                    <Text style={styles.modalSub}>
                      Enter your 6-character promo code.
                    </Text>

                    <TextInput
                      ref={promoInputRef}
                      value={promoCodeInput}
                      onChangeText={(txt) => {
                        setPromoError(null);
                        setPromoCodeInput(txt.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 6));
                      }}
                      placeholder="Enter your code"
                      placeholderTextColor="#94A3B8"
                      autoCapitalize="characters"
                      autoCorrect={false}
                      autoFocus={true}
                      showSoftInputOnFocus={true}
                      maxLength={6}
                      style={styles.promoInput}
                    />

                    {promoError && <Text style={styles.promoErrorText}>{promoError}</Text>}

                    <TouchableOpacity
                      onPress={handleRedeemPromo}
                      disabled={promoCodeInput.length !== 6 || redeemingPromo}
                      activeOpacity={0.85}
                      style={[
                        styles.redeemBtn,
                        (promoCodeInput.length !== 6 || redeemingPromo) && { opacity: 0.6 },
                      ]}
                    >
                      {redeemingPromo ? (
                        <ActivityIndicator size="small" color="#FFFFFF" />
                      ) : (
                        <Text style={styles.redeemBtnText}>Redeem Code</Text>
                      )}
                    </TouchableOpacity>
                  </Animated.View>
                </TouchableWithoutFeedback>
              </View>
            </TouchableWithoutFeedback>
          </KeyboardAvoidingView>
        </Animated.View>
      )}

      {celebrationKey > 0 && <CelebrationRibbons key={celebrationKey} />}
    </SafeAreaView>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#FFFFFF',
  },
  scrollContent: {
    paddingHorizontal: 20,
    paddingTop: 10,
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: 16,
    marginBottom: 16,
  },
  screenTitle: {
    fontFamily: 'PlusJakartaSans-Medium',
    fontSize: 25,
    color: '#111117',
    letterSpacing: -0.4,
  },
  headerActivePill: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    backgroundColor: '#ECFDF5',
    borderWidth: 1,
    borderColor: '#BBF7D0',
    paddingHorizontal: 11,
    paddingVertical: 6,
    minHeight: 28,
    borderRadius: 999,
    flexShrink: 0,
  },
  headerActivePillText: {
    fontFamily: 'PlusJakartaSans-Bold',
    fontSize: 11.5,
    lineHeight: 14,
    color: '#047A36',
    includeFontPadding: false,
    textAlignVertical: 'center',
  },
  loadingWrap: {
    paddingTop: 60,
    alignItems: 'center',
  },
  walletCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 18,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    paddingHorizontal: 16,
    paddingVertical: 14,
    marginBottom: 20,
    shadowColor: '#0F172A',
    shadowOpacity: 0.04,
    shadowRadius: 8,
    shadowOffset: { width: 0, height: 2 },
    elevation: 1,
  },
  walletLeft: {
    flex: 1,
    paddingRight: 10,
  },
  walletLabel: {
    fontFamily: 'PlusJakartaSans-Medium',
    fontSize: 12,
    color: '#64748B',
    marginBottom: 2,
  },
  walletAmount: {
    fontFamily: 'PlusJakartaSans-Bold',
    fontSize: 26,
    lineHeight: 30,
    color: '#0F172A',
    includeFontPadding: false,
  },
  walletToggleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderTopWidth: 1,
    borderTopColor: '#F1F5F9',
    marginTop: 12,
    paddingTop: 12,
  },
  walletToggleLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    flex: 1,
    paddingRight: 10,
  },
  walletToggleText: {
    fontFamily: 'PlusJakartaSans-Medium',
    fontSize: 13,
    lineHeight: 16,
    color: '#475569',
    includeFontPadding: false,
    textAlignVertical: 'center',
    flex: 1,
  },
  walletToggleTextActive: {
    fontFamily: 'PlusJakartaSans-SemiBold',
    color: '#047A36',
  },
  rowBetween: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  rowCenter: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
  },
  applyPromoBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#ECFDF5',
    borderWidth: 1,
    borderColor: '#BBF7D0',
    paddingHorizontal: 12,
    paddingVertical: 9,
    minHeight: 36,
    borderRadius: 12,
    flexShrink: 0,
  },
  applyPromoText: {
    fontFamily: 'PlusJakartaSans-Bold',
    fontSize: 12,
    lineHeight: 15,
    color: '#047A36',
    includeFontPadding: false,
    textAlignVertical: 'center',
  },
  dotWrap: {
    width: 10,
    height: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  dotPulse: {
    position: 'absolute',
    width: 10,
    height: 10,
    borderRadius: 5,
    backgroundColor: '#047A36',
  },
  dotActive: {
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: '#047A36',
  },
  dotInactive: {
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: '#94A3B8',
  },
  offlineBadge: {
    backgroundColor: '#F1F5F9',
    paddingHorizontal: 11,
    paddingVertical: 6,
    minHeight: 28,
    borderRadius: 999,
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },
  offlineBadgeText: {
    fontFamily: 'PlusJakartaSans-Bold',
    fontSize: 10.5,
    lineHeight: 13,
    color: '#64748B',
    letterSpacing: 0.4,
    includeFontPadding: false,
    textAlignVertical: 'center',
  },
  toggleTrack: {
    width: 44,
    height: 24,
    borderRadius: 12,
    justifyContent: 'center',
  },
  toggleThumb: {
    width: 20,
    height: 20,
    borderRadius: 10,
    backgroundColor: '#FFFFFF',
    shadowColor: '#000',
    shadowOpacity: 0.16,
    shadowRadius: 2.5,
    shadowOffset: { width: 0, height: 1 },
    elevation: 2,
  },
  sectionTitle: {
    fontFamily: 'PlusJakartaSans-Bold',
    fontSize: 15.5,
    color: '#0F172A',
    marginBottom: 12,
  },
  sectionTitleNoMargin: {
    fontFamily: 'PlusJakartaSans-Bold',
    fontSize: 15.5,
    color: '#0F172A',
  },
  plansSection: {
    marginBottom: 22,
  },
  plansGrid: {
    flexDirection: 'row',
    gap: 12,
  },
  planGridCard: {
    flex: 1,
    borderRadius: 18,
    padding: 14,
    paddingTop: 16,
    borderWidth: 1.5,
    position: 'relative',
  },
  planCardDefault: {
    backgroundColor: '#FFFFFF',
    borderColor: '#E2E8F0',
  },
  planCardSelected: {
    backgroundColor: '#F0FDF4',
    borderColor: '#047A36',
    borderWidth: 2,
  },
  bestValueFloatingTag: {
    position: 'absolute',
    top: -10,
    right: 12,
    backgroundColor: '#047A36',
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 999,
    alignItems: 'center',
    justifyContent: 'center',
  },
  bestValueFloatingText: {
    fontFamily: 'PlusJakartaSans-Bold',
    fontSize: 9,
    lineHeight: 12,
    letterSpacing: 0.4,
    color: '#FFFFFF',
    includeFontPadding: false,
    textAlignVertical: 'center',
  },
  planGridTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 2,
  },
  radioSelectedCheck: {
    width: 20,
    height: 20,
    borderRadius: 10,
    backgroundColor: '#047A36',
    alignItems: 'center',
    justifyContent: 'center',
  },
  radioUnselectedRing: {
    width: 20,
    height: 20,
    borderRadius: 10,
    borderWidth: 1.5,
    borderColor: '#CBD5E1',
  },
  planTitle: {
    fontFamily: 'PlusJakartaSans-Bold',
    fontSize: 15,
    lineHeight: 19,
    includeFontPadding: false,
  },
  planDurationSub: {
    fontFamily: 'PlusJakartaSans-Medium',
    fontSize: 12,
    color: '#64748B',
    marginBottom: 12,
  },
  planPriceRow: {
    flexDirection: 'row',
    alignItems: 'baseline',
    gap: 6,
  },
  planPriceText: {
    fontFamily: 'PlusJakartaSans-Bold',
    fontSize: 22,
    lineHeight: 26,
    includeFontPadding: false,
  },
  planStrikeText: {
    fontFamily: 'PlusJakartaSans-Medium',
    fontSize: 12.5,
    color: '#94A3B8',
    textDecorationLine: 'line-through',
  },
  planSaveInlineText: {
    fontFamily: 'PlusJakartaSans-SemiBold',
    fontSize: 11,
    color: '#15803D',
    marginTop: 4,
  },
  payCtaBtn: {
    backgroundColor: '#047A36',
    borderRadius: 15,
    height: 52,
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: '#047A36',
    shadowOpacity: 0.22,
    shadowRadius: 8,
    shadowOffset: { width: 0, height: 4 },
    elevation: 3,
  },
  payCtaText: {
    fontFamily: 'PlusJakartaSans-Bold',
    fontSize: 15,
    lineHeight: 18,
    color: '#FFFFFF',
    includeFontPadding: false,
    textAlignVertical: 'center',
  },
  historyHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 10,
  },
  historyCountText: {
    fontFamily: 'PlusJakartaSans-Medium',
    fontSize: 12,
    color: '#64748B',
  },
  emptyHistoryCard: {
    backgroundColor: '#F8FAFC',
    borderRadius: 16,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    paddingVertical: 22,
    paddingHorizontal: 20,
    alignItems: 'center',
  },
  emptyHistoryTitle: {
    fontFamily: 'PlusJakartaSans-SemiBold',
    fontSize: 14,
    color: '#0F172A',
  },
  emptyHistorySub: {
    fontFamily: 'PlusJakartaSans-Medium',
    fontSize: 12,
    color: '#64748B',
    marginTop: 3,
    textAlign: 'center',
  },
  historyGroupCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 18,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    overflow: 'hidden',
  },
  historyRowItem: {
    paddingHorizontal: 14,
    paddingVertical: 13,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  historyRowDivider: {
    borderBottomWidth: 1,
    borderBottomColor: '#F1F5F9',
  },
  historyLeftRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 11,
    flex: 1,
    paddingRight: 8,
  },
  historyIconBox: {
    width: 34,
    height: 34,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  historyIconBrand: {
    backgroundColor: '#ECFDF5',
  },
  historyIconFail: {
    backgroundColor: '#FEF2F2',
  },
  historyPlanName: {
    fontFamily: 'PlusJakartaSans-SemiBold',
    fontSize: 14,
    color: '#0F172A',
  },
  historyDate: {
    fontFamily: 'PlusJakartaSans-Medium',
    fontSize: 11.5,
    color: '#64748B',
    marginTop: 1,
  },
  historyAmount: {
    fontFamily: 'PlusJakartaSans-Bold',
    fontSize: 14,
    color: '#0F172A',
    marginBottom: 2,
  },
  historyStatusInline: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  historyStatusDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
  },
  historyStatusLabel: {
    fontFamily: 'PlusJakartaSans-SemiBold',
    fontSize: 11,
    lineHeight: 13,
    includeFontPadding: false,
    textAlignVertical: 'center',
  },
  paginationRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: 14,
  },
  pageBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    backgroundColor: '#FFFFFF',
    gap: 4,
  },
  pageBtnDisabled: {
    backgroundColor: '#F8FAFC',
    opacity: 0.55,
  },
  pageBtnText: {
    fontFamily: 'PlusJakartaSans-Bold',
    fontSize: 12,
    lineHeight: 15,
    includeFontPadding: false,
    textAlignVertical: 'center',
    color: '#0F172A',
  },
  pageIndicatorText: {
    fontFamily: 'PlusJakartaSans-Medium',
    fontSize: 12,
    color: '#64748B',
  },
  pagePillsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  pagePill: {
    width: 28,
    height: 28,
    borderRadius: 8,
    backgroundColor: '#F8FAFC',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    alignItems: 'center',
    justifyContent: 'center',
  },
  pagePillActive: {
    backgroundColor: '#047A36',
    borderColor: '#047A36',
  },
  pagePillText: {
    fontFamily: 'PlusJakartaSans-Medium',
    fontSize: 12,
    lineHeight: 15,
    includeFontPadding: false,
    textAlignVertical: 'center',
    color: '#64748B',
  },
  pagePillTextActive: {
    color: '#FFFFFF',
    fontFamily: 'PlusJakartaSans-Bold',
  },
  toastWrapper: {
    position: 'absolute',
    left: 16,
    right: 16,
    zIndex: 9999,
    elevation: 10,
  },
  toastBox: {
    backgroundColor: '#FFFFFF',
    borderRadius: 18,
    borderWidth: 1,
    overflow: 'hidden',
    shadowColor: '#000',
    shadowOpacity: 0.14,
    shadowRadius: 10,
    shadowOffset: { width: 0, height: 5 },
    elevation: 8,
  },
  toastInnerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 13,
  },
  toastIconCircle: {
    width: 38,
    height: 38,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 11,
  },
  toastTitle: {
    fontFamily: 'PlusJakartaSans-Bold',
    fontSize: 13.5,
    color: '#0F172A',
  },
  toastSubtitle: {
    fontFamily: 'PlusJakartaSans-Medium',
    fontSize: 12,
    color: '#64748B',
    marginTop: 2,
  },
  toastCloseBtn: {
    padding: 6,
    borderRadius: 999,
    backgroundColor: '#F1F5F9',
  },
  toastProgressTrack: {
    width: '100%',
    height: 3.5,
    backgroundColor: '#F1F5F9',
    overflow: 'hidden',
  },
  promoOverlayRoot: {
    zIndex: 99998,
    elevation: 99998,
  },
  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(15, 23, 42, 0.5)',
    justifyContent: 'center',
    paddingHorizontal: 20,
  },
  modalCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 22,
    padding: 20,
  },
  modalTitle: {
    fontFamily: 'PlusJakartaSans-Bold',
    fontSize: 18,
    color: '#0F172A',
  },
  promoSubRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: 6,
    marginBottom: 14,
    gap: 8,
  },
  modalSubCompact: {
    fontFamily: 'PlusJakartaSans-Medium',
    fontSize: 12.5,
    color: '#64748B',
    flex: 1,
  },
  promoCharCount: {
    fontFamily: 'PlusJakartaSans-Bold',
    fontSize: 12,
    color: '#94A3B8',
  },
  modalSub: {
    fontFamily: 'PlusJakartaSans-Medium',
    fontSize: 13,
    color: '#64748B',
    marginTop: 6,
    marginBottom: 16,
  },
  promoInput: {
    borderWidth: 1.5,
    borderColor: '#CBD5E1',
    borderRadius: 14,
    paddingHorizontal: 14,
    paddingVertical: 13,
    fontFamily: 'PlusJakartaSans-Bold',
    fontSize: 16,
    color: '#0F172A',
    letterSpacing: 3,
    backgroundColor: '#F8FAFC',
  },
  promoErrorText: {
    fontFamily: 'PlusJakartaSans-Medium',
    fontSize: 12.5,
    color: '#DC2626',
    marginTop: 8,
  },
  redeemBtn: {
    backgroundColor: '#047A36',
    borderRadius: 14,
    paddingVertical: 14,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 16,
  },
  redeemBtnText: {
    fontFamily: 'PlusJakartaSans-Bold',
    fontSize: 14.5,
    lineHeight: 18,
    includeFontPadding: false,
    textAlignVertical: 'center',
    color: '#FFFFFF',
  },
});
