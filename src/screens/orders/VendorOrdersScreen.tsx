import React, { useState, useEffect, useCallback, useRef } from 'react';
import {
  View,
  Text,
  TouchableOpacity,
  StyleSheet,
  ScrollView,
  Alert,
  RefreshControl,
  Vibration,
  Animated,
  StatusBar,
  Modal,
  Platform,
  Linking,
  ActivityIndicator,
  AppState,
  PermissionsAndroid,
  TextInput,
  DeviceEventEmitter,
} from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Defs, LinearGradient as SvgGradient, Stop, Rect } from 'react-native-svg';
import { Ionicons } from '@expo/vector-icons';
import { useFocusEffect } from '@react-navigation/native';
import { dusmintApi } from '../../api-client/client';
import { VendorOrderPart } from '../../api-client/types';
import { useVendorAuthStore } from '../../state/useVendorAuthStore';
import { subscribeVendorOrders } from '../../services/realtimeOrders';
import { addNewOrderPushListener, registerVendorPushToken } from '../../services/pushNotifications';
import { VendorOrdersSkeleton } from '../../ui/components/SkeletonLoader';
import { useKeyboardHeight } from '../../components/KeyboardAwareScrollView';

// Format real-time date and time without seconds (e.g. "Mon 23 Nov, 6:54 pm")
const formatCurrentDateTime = (date: Date): string => {
  const days = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
  const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  const dayName = days[date.getDay()];
  const dayNum = date.getDate();
  const monthName = months[date.getMonth()];
  let hours = date.getHours();
  const minutes = date.getMinutes();
  const ampm = hours >= 12 ? 'pm' : 'am';
  hours = hours % 12;
  hours = hours ? hours : 12;
  const minuteStr = minutes < 10 ? '0' + minutes : minutes;
  return `${dayName} ${dayNum} ${monthName}, ${hours}:${minuteStr} ${ampm}`;
};

// Format order placed/updated time (e.g. "10:42 am")
const formatOrderTime = (iso?: string, fallbackSlot?: string): string => {
  if (iso) {
    const parsed = new Date(iso);
    if (!Number.isNaN(parsed.getTime())) {
      let hours = parsed.getHours();
      const minutes = parsed.getMinutes();
      const ampm = hours >= 12 ? 'pm' : 'am';
      hours = hours % 12 || 12;
      const minuteStr = minutes < 10 ? '0' + minutes : String(minutes);
      return `${hours}:${minuteStr} ${ampm}`;
    }
  }
  if (fallbackSlot) {
    const match = fallbackSlot.match(/(\d{1,2}:\d{2}\s*(?:AM|PM|am|pm)?)/);
    if (match) return match[1].toLowerCase();
  }
  return 'Just now';
};

const formatDisplayOrderCode = (code?: string): string => {
  if (!code) return '#DM-ORDER';
  return code.startsWith('#') ? code : `#${code}`;
};

const formatPackWeight = (grams?: number | null): string | null => {
  if (!grams || grams <= 0) return null;
  return grams >= 1000 ? `${(grams / 1000).toFixed(2)} kg` : `${grams} g`;
};

const isTodayIst = (iso?: string | null): boolean => {
  if (!iso) return false;
  const parsed = new Date(iso);
  if (Number.isNaN(parsed.getTime())) return false;
  const istOffsetMs = 5.5 * 60 * 60 * 1000;
  const orderIst = new Date(parsed.getTime() + istOffsetMs);
  const nowIst = new Date(Date.now() + istOffsetMs);
  return (
    orderIst.getUTCFullYear() === nowIst.getUTCFullYear() &&
    orderIst.getUTCMonth() === nowIst.getUTCMonth() &&
    orderIst.getUTCDate() === nowIst.getUTCDate()
  );
};

const formatAcceptRemaining = (deadlineIso?: string | null, nowMs: number = Date.now()): string | null => {
  if (!deadlineIso) return null;
  const ms = new Date(deadlineIso).getTime() - nowMs;
  if (!Number.isFinite(ms)) return null;
  if (ms <= 0) return 'Expiring';
  const totalSec = Math.ceil(ms / 1000);
  const m = Math.floor(totalSec / 60);
  const s = totalSec % 60;
  return `${m}:${s < 10 ? '0' : ''}${s}`;
};

export const VendorOrdersScreen: React.FC<{ navigation: any }> = ({ navigation }) => {
  const insets = useSafeAreaInsets();
  const keyboardHeight = useKeyboardHeight();
  const user = useVendorAuthStore((s) => s.user);
  const activeVendor = useVendorAuthStore((s) => s.activeVendor);
  const isStoreOpen = useVendorAuthStore((s) => s.isStoreOpen);
  const setStoreOpen = useVendorAuthStore((s) => s.setStoreOpen);
  const breakUntil = useVendorAuthStore((s) => s.breakUntil);
  const setStoreBreak = useVendorAuthStore((s) => s.setStoreBreak);

  const [activeTab, setActiveTab] = useState<'to_pack' | 'ready' | 'delivered'>('to_pack');
  const [selectedVendorId, setSelectedVendorId] = useState<string>(activeVendor?.id || '');
  const [orders, setOrders] = useState<VendorOrderPart[]>([]);
  const [initialLoading, setInitialLoading] = useState<boolean>(true);
  const [refreshing, setRefreshing] = useState<boolean>(false);
  const [todayIncome, setTodayIncome] = useState<number>(0);
  const [todayOrdersCountMetric, setTodayOrdersCountMetric] = useState<number>(0);
  const [todayDeliveredCountMetric, setTodayDeliveredCountMetric] = useState<number>(0);
  const [actionLoadingId, setActionLoadingId] = useState<string | null>(null);
  const [expandedOrderIds, setExpandedOrderIds] = useState<Record<string, boolean>>({});
  const [showBreakModal, setShowBreakModal] = useState<boolean>(false);
  const [shortageOrder, setShortageOrder] = useState<VendorOrderPart | null>(null);
  const [shortageItemIds, setShortageItemIds] = useState<Record<string, boolean>>({});
  const [shortageNote, setShortageNote] = useState<string>('');
  const [currentDateTime, setCurrentDateTime] = useState<string>(() => formatCurrentDateTime(new Date()));
  const [nowTickMs, setNowTickMs] = useState<number>(() => Date.now());
  const previousOrderCountRef = useRef<number>(0);

  // Notification permission banner state & active subscription cache
  const [notifDenied, setNotifDenied] = useState<boolean>(false);
  const [notifPromptCount, setNotifPromptCount] = useState<number>(0);
  const hasActivePackRef = useRef<boolean | null>(null);
  const token = useVendorAuthStore((s) => s.token);

  const checkNotificationPermission = useCallback(async () => {
    try {
      let granted = true;
      if (Platform.OS === 'android' && Platform.Version >= 33) {
        granted = await PermissionsAndroid.check(PermissionsAndroid.PERMISSIONS.POST_NOTIFICATIONS);
      }
      if (granted) {
        try {
          // eslint-disable-next-line @typescript-eslint/no-var-requires
          const Notifications = require('expo-notifications');
          if (Notifications?.getPermissionsAsync) {
            const perms = await Notifications.getPermissionsAsync();
            granted = perms?.granted === true || perms?.status === 'granted';
          }
        } catch {}
      }
      setNotifDenied(!granted);
      if (granted) {
        setNotifPromptCount(0);
      }
    } catch {}
  }, []);

  const refreshSubscriptionStatus = useCallback(async () => {
    const vid = activeVendor?.id || selectedVendorId;
    if (!vid) return;
    try {
      const res = await dusmintApi.getVendorActiveSubscription(vid);
      const isActive = Boolean(res?.active);
      hasActivePackRef.current = isActive;
      if (!isActive && useVendorAuthStore.getState().isStoreOpen) {
        setStoreOpen(false);
      }
    } catch {}
  }, [activeVendor?.id, selectedVendorId, setStoreOpen]);

  useFocusEffect(
    useCallback(() => {
      checkNotificationPermission();
      refreshSubscriptionStatus();
    }, [checkNotificationPermission, refreshSubscriptionStatus])
  );

  useEffect(() => {
    const sub = AppState.addEventListener('change', (state) => {
      if (state === 'active') {
        checkNotificationPermission();
        refreshSubscriptionStatus();
      }
    });
    return () => sub.remove();
  }, [checkNotificationPermission, refreshSubscriptionStatus]);

  const handleTurnOnNotifications = async () => {
    const nextAttempt = notifPromptCount + 1;
    setNotifPromptCount(nextAttempt);

    if (notifPromptCount === 0) {
      try {
        let granted = false;
        if (Platform.OS === 'android' && Platform.Version >= 33) {
          const result = await PermissionsAndroid.request(
            PermissionsAndroid.PERMISSIONS.POST_NOTIFICATIONS
          );
          granted = result === PermissionsAndroid.RESULTS.GRANTED;
        } else {
          // eslint-disable-next-line @typescript-eslint/no-var-requires
          const Notifications = require('expo-notifications');
          const res = await Notifications?.requestPermissionsAsync?.();
          granted = res?.granted === true || res?.status === 'granted';
        }

        if (granted) {
          setNotifDenied(false);
          setNotifPromptCount(0);
          registerVendorPushToken(token, activeVendor?.id || selectedVendorId).catch(() => {});
          return;
        }
      } catch {}
    }

    Linking.openSettings().catch(() => {});
  };

  // Check store break status
  const isOnBreak = Boolean(breakUntil && Date.now() < breakUntil);
  const breakMinutesLeft = breakUntil
    ? Math.max(1, Math.round((breakUntil - Date.now()) / 60000))
    : 0;

  // Real-time clock updating every 20s (no seconds shown, practically 0 CPU usage)
  useEffect(() => {
    const timer = setInterval(() => {
      setCurrentDateTime(formatCurrentDateTime(new Date()));
    }, 20000);
    return () => clearInterval(timer);
  }, []);

  // Animated sliding indicator for 3 status tabs (0: to_pack, 1: ready, 2: delivered)
  const tabAnim = useRef(new Animated.Value(0)).current;

  // 1. Bind strictly to the logged-in user's own shop & always sync latest is_open from server on mount
  useEffect(() => {
    if (activeVendor?.id) {
      setSelectedVendorId(activeVendor.id);
    }
    const cleanPhone = (user?.phone || activeVendor?.owner_phone || '').replace(/\D/g, '').slice(-10);
    if (!cleanPhone) return;

    dusmintApi
      .getMyVendorProfile(cleanPhone)
      .then((profile) => {
        if (profile) {
          useVendorAuthStore.getState().setActiveVendor(profile);
          setSelectedVendorId(profile.id);
          if (typeof profile.has_active_subscription === 'boolean') {
            hasActivePackRef.current = profile.has_active_subscription;
          }
        }
      })
      .catch(() => {});
  }, [user?.phone]);

  // 2. Fetch vendor orders & sync real earnings
  const fetchOrders = useCallback(async () => {
    try {
      const targetVendorId = activeVendor?.id || selectedVendorId;
      if (!targetVendorId) {
        setOrders([]);
        setTodayIncome(0);
        setTodayOrdersCountMetric(0);
        setTodayDeliveredCountMetric(0);
        useVendorAuthStore.getState().setPendingOrdersCount(0);
        return;
      }

      const [data, earnings] = await Promise.all([
        dusmintApi.getVendorOrders(targetVendorId),
        dusmintApi.getVendorEarnings(targetVendorId).catch(() => null),
      ]);

      const orderList = Array.isArray(data) ? data : [];
      setOrders(orderList);

      // Alert on new incoming orders needing action
      const pendingCount = orderList.filter((o) =>
        o.status === 'pending' || o.status === 'accepted' || o.status === 'packing'
      ).length;
      useVendorAuthStore.getState().setPendingOrdersCount(pendingCount);
      if (previousOrderCountRef.current > 0 && pendingCount > previousOrderCountRef.current) {
        Vibration.vibrate([0, 500, 200, 500]);
        Alert.alert('New Order Received', 'A customer order has arrived. Please pack the items.');
      }
      previousOrderCountRef.current = pendingCount;

      if (earnings) {
        const netPaise =
          typeof earnings.todayNetIncomePaise === 'number'
            ? earnings.todayNetIncomePaise
            : typeof earnings.netPayoutPendingPaise === 'number'
            ? earnings.netPayoutPendingPaise
            : 0;
        setTodayIncome(Math.round(netPaise / 100));
        setTodayOrdersCountMetric(
          typeof earnings.todayOrdersCount === 'number'
            ? earnings.todayOrdersCount
            : orderList.filter((o) => isTodayIst(o.createdAt)).length
        );
        setTodayDeliveredCountMetric(
          typeof earnings.todayDeliveredCount === 'number'
            ? earnings.todayDeliveredCount
            : orderList.filter((o) => o.status === 'delivered' && isTodayIst(o.createdAt)).length
        );
      } else {
        const todayList = orderList.filter((o) => isTodayIst(o.createdAt));
        const todayNet = todayList
          .filter((o) => ['ready', 'picked_up', 'delivered'].includes(o.status))
          .reduce((sum, o) => {
            const pct = o.commissionPct ?? 10;
            const net = o.netPayoutPaise ?? Math.round(o.subtotalPaise * (1 - pct / 100));
            return sum + net;
          }, 0);
        setTodayIncome(Math.round(todayNet / 100));
        setTodayOrdersCountMetric(todayList.length);
        setTodayDeliveredCountMetric(todayList.filter((o) => o.status === 'delivered').length);
      }
    } catch {
      // Preserve last fetched state on transient network hiccup without injecting fake data
    } finally {
      setInitialLoading(false);
      setRefreshing(false);
    }
  }, [activeVendor?.id, selectedVendorId]);

  useEffect(() => {
    fetchOrders();
    const interval = setInterval(() => {
      fetchOrders();
    }, 8000);
    return () => clearInterval(interval);
  }, [fetchOrders]);

  useFocusEffect(
    useCallback(() => {
      fetchOrders();
    }, [fetchOrders])
  );

  useEffect(() => {
    const t = setInterval(() => {
      setNowTickMs(Date.now());
    }, 1000);
    return () => clearInterval(t);
  }, []);

  // Real-time WebSocket (`vendor:{vendorId}`) + FCM foreground listener -> instant To Pack updates
  useEffect(() => {
    const targetVendorId = activeVendor?.id || selectedVendorId;
    if (!targetVendorId) return;

    const unsubscribeWs = subscribeVendorOrders(
      targetVendorId,
      (evt) => {
        if (evt.event === 'new_order' && evt.payload?.partId) {
          const p = evt.payload;
          const subtotalPaise =
            typeof p.subtotalPaise === 'number'
              ? p.subtotalPaise
              : Math.round(Number(p.subtotal || 0) * 100);
          const incomingOrder: VendorOrderPart = {
            partId: p.partId,
            orderId: p.orderId,
            orderCode: p.orderCode || p.orderNumber || '#DM-ORDER',
            status: 'pending',
            slotTime: p.slotTime || '',
            subtotalPaise,
            commissionPct: p.commissionPct,
            netPayoutPaise: p.netPayoutPaise,
            acceptDeadline: p.acceptDeadline || undefined,
            paymentMode: p.paymentMode || undefined,
            createdAt: p.createdAt || new Date().toISOString(),
            items: Array.isArray(p.items) ? p.items : [],
          };

          setOrders((prev) => {
            if (prev.some((o) => o.partId === incomingOrder.partId)) {
              return prev;
            }
            const next = [incomingOrder, ...prev];
            const pendingCount = next.filter(
              (o) => o.status === 'pending' || o.status === 'accepted' || o.status === 'packing'
            ).length;
            useVendorAuthStore.getState().setPendingOrdersCount(pendingCount);
            previousOrderCountRef.current = pendingCount;
            return next;
          });
        } else if (evt.event === 'order_cancelled' && evt.payload?.partId) {
          const cancelledPartId = evt.payload.partId;
          setOrders((prev) => prev.filter((o) => o.partId !== cancelledPartId));
        }
        fetchOrders();
      },
      () => {
        fetchOrders();
      }
    );

    const unsubscribePush = addNewOrderPushListener(() => {
      fetchOrders();
    });

    const unsubscribeVoiceOrders = DeviceEventEmitter.addListener('dusmint:orders_updated', () => {
      fetchOrders();
    });

    return () => {
      unsubscribeWs();
      unsubscribePush();
      unsubscribeVoiceOrders.remove();
    };
  }, [activeVendor?.id, selectedVendorId, fetchOrders]);

  const onRefresh = () => {
    setRefreshing(true);
    fetchOrders();
  };

  const handleAcceptOrder = async (order: VendorOrderPart) => {
    if (actionLoadingId) return;
    setActionLoadingId(order.partId);
    try {
      await dusmintApi.acceptVendorOrder(order.partId, (activeVendor?.id || selectedVendorId) || undefined);
      setOrders((prev) =>
        prev.map((o) => (o.partId === order.partId ? { ...o, status: 'accepted' } : o))
      );
      fetchOrders();
    } catch (err: any) {
      Alert.alert(
        'Accept Failed',
        err?.response?.data?.message || err?.message || 'Could not accept order'
      );
    } finally {
      setActionLoadingId(null);
    }
  };

  const handleRejectOrder = (order: VendorOrderPart) => {
    const displayCode = formatDisplayOrderCode(order.orderCode);
    const submitReject = async (reason: string) => {
      setActionLoadingId(order.partId);
      try {
        await dusmintApi.rejectVendorOrder(
          order.partId,
          reason,
          (activeVendor?.id || selectedVendorId) || undefined
        );
        setOrders((prev) => prev.filter((o) => o.partId !== order.partId));
        fetchOrders();
      } catch (err: any) {
        Alert.alert(
          'Reject Failed',
          err?.response?.data?.message || err?.message || 'Could not reject order'
        );
      } finally {
        setActionLoadingId(null);
      }
    };

    Alert.alert(
      `Reject ${displayCode}?`,
      'Select a reason. Customer will be refunded or notified immediately.',
      [
        { text: 'Cancel', style: 'cancel' },
        { text: 'Out of Stock', style: 'destructive', onPress: () => submitReject('Out of stock') },
        { text: 'Store Busy / Closing', style: 'destructive', onPress: () => submitReject('Store closing soon') },
      ]
    );
  };

  const switchAnim = useRef(new Animated.Value(isStoreOpen ? 1 : 0)).current;

  useEffect(() => {
    Animated.timing(switchAnim, {
      toValue: isStoreOpen ? 1 : 0,
      duration: 380,
      useNativeDriver: false,
    }).start();
  }, [isStoreOpen, switchAnim]);

  // Store status toggle handler (requires active Daily/Monthly pack to go Online; Offline never pauses pack timer)
  const handleToggleStoreStatus = async () => {
    const nextState = !isStoreOpen;
    const targetId = activeVendor?.id || selectedVendorId;

    if (nextState === true && targetId) {
      if (hasActivePackRef.current !== true) {
        const subCheck = await dusmintApi.getVendorActiveSubscription(targetId).catch(() => null);
        const isActive = Boolean(subCheck?.active);
        hasActivePackRef.current = isActive;
        if (!isActive) {
          try {
            Vibration.vibrate(25);
          } catch {}
          navigation.navigate('VendorRecharge', { showRechargeRequired: true });
          return;
        }
      }
    }

    setStoreOpen(nextState);
    try {
      Vibration.vibrate(20);
    } catch {}

    if (targetId) {
      dusmintApi.toggleVendorStatus(targetId, nextState).catch((err: any) => {
        setStoreOpen(!nextState);
        if (err?.response?.status === 402 || err?.response?.data?.error === 'SUBSCRIPTION_REQUIRED') {
          hasActivePackRef.current = false;
          navigation.navigate('VendorRecharge', { showRechargeRequired: true });
        } else {
          Alert.alert('Status Update Failed', 'Could not update store status. Please try again.');
        }
      });
    }
  };

  // Break handlers
  const handleApplyBreak = (minutes: number) => {
    try {
      Vibration.vibrate(25);
    } catch {}
    setStoreBreak(minutes);
    setShowBreakModal(false);
  };

  const handleEndBreak = () => {
    try {
      Vibration.vibrate(25);
    } catch {}
    setStoreBreak(null);
    setShowBreakModal(false);
  };

  // Tab selection with spring animation (0: to_pack, 1: ready, 2: delivered)
  const handleSelectTab = (tabKey: 'to_pack' | 'ready' | 'delivered', idx: number) => {
    setActiveTab(tabKey);
    Animated.spring(tabAnim, {
      toValue: idx,
      useNativeDriver: false,
      tension: 65,
      friction: 10,
    }).start();
  };

  // 3-Stage Pipeline:
  // 1. To Pack: Orders needing merchant action (pending, accepted, packing)
  const toPackOrders = orders.filter(
    (o) => o.status === 'pending' || o.status === 'accepted' || o.status === 'packing'
  );
  // 2. Ready: Packed & awaiting rider pickup, or picked up & in transit
  const readyOrders = orders.filter((o) => o.status === 'ready' || o.status === 'picked_up');
  // 3. Delivered: Strictly completed customer deliveries
  const deliveredOrders = orders.filter((o) => o.status === 'delivered');

  const displayedOrders =
    activeTab === 'to_pack'
      ? toPackOrders
      : activeTab === 'ready'
      ? readyOrders
      : deliveredOrders;

  const toggleExpandItems = (partId: string) => {
    setExpandedOrderIds((prev) => ({ ...prev, [partId]: !prev[partId] }));
  };

  const handleCallPhone = (phone?: string | null) => {
    if (!phone) return;
    const cleaned = phone.replace(/[^\d+]/g, '');
    if (!cleaned) return;
    Linking.openURL(`tel:${cleaned}`).catch(() => {
      Alert.alert('Cannot Open Dialer', `Please dial ${phone}`);
    });
  };

  // Shortage alert action wired to backend with real item picker modal
  const handleReportShortage = (order: VendorOrderPart) => {
    setShortageOrder(order);
    setShortageItemIds({});
    setShortageNote('');
  };

  const toggleShortageItem = (itemId: string) => {
    setShortageItemIds((prev) => ({ ...prev, [itemId]: !prev[itemId] }));
  };

  const handleSubmitShortage = async () => {
    if (!shortageOrder) return;
    const selectedIds = Object.keys(shortageItemIds).filter((k) => shortageItemIds[k]);
    if (selectedIds.length === 0) {
      Alert.alert('Select Items', 'Please select at least one out-of-stock item.');
      return;
    }
    setActionLoadingId(shortageOrder.partId);
    try {
      await dusmintApi.reportOrderShortage(shortageOrder.partId, {
        vendorId: (activeVendor?.id || selectedVendorId) || undefined,
        reason: shortageNote.trim() || 'Item unavailable in store',
        itemIds: selectedIds,
      });
      setShortageOrder(null);
      Alert.alert('Shortage Reported', 'Customer and operations have been informed.');
      fetchOrders();
    } catch (err: any) {
      Alert.alert(
        'Report Failed',
        err?.response?.data?.message || err?.message || 'Could not report shortage.'
      );
    } finally {
      setActionLoadingId(null);
    }
  };

  return (
    <SafeAreaView style={styles.container} edges={['top']}>
      <StatusBar barStyle="dark-content" />

      {/* Soft Green / Red Gradient Accent Header Background */}
      <View style={StyleSheet.absoluteFill} pointerEvents="none">
        <Svg width="100%" height={260}>
          <Defs>
            <SvgGradient id="ordersAccentGrad" x1="0" y1="0" x2="0" y2="1">
              <Stop offset="0%" stopColor={isStoreOpen ? '#E8F5EC' : '#FEE2E2'} />
              <Stop offset="100%" stopColor="#FFFFFF" />
            </SvgGradient>
          </Defs>
          <Rect width="100%" height={260} fill="url(#ordersAccentGrad)" />
        </Svg>
      </View>

      <ScrollView
        contentContainerStyle={[styles.scrollContent, { paddingBottom: insets.bottom + 100 }]}
        showsVerticalScrollIndicator={false}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} colors={['#047A36']} />}
      >
        {notifDenied && (
          <TouchableOpacity
            onPress={handleTurnOnNotifications}
            activeOpacity={0.85}
            style={styles.notifPermBar}
          >
            <View style={styles.notifPermLeft}>
              <Ionicons name="notifications-off-outline" size={16} color="#FFFFFF" />
              <Text style={styles.notifPermText} numberOfLines={1}>
                {notifPromptCount >= 1
                  ? 'Open Settings to turn on notifications'
                  : 'Turn on notifications to never miss an order'}
              </Text>
            </View>
            <Ionicons name="chevron-forward" size={16} color="#FFFFFF" />
          </TouchableOpacity>
        )}

        {/* Screen Header - Simple Title on Left, Closed Label + Real-Time Date & Time on Right */}
        <View style={styles.headerRow}>
          <Text style={styles.screenTitle}>Orders</Text>
          <View style={styles.headerRightCol}>
            {!isStoreOpen && (
              <Text style={styles.storeClosedText}>Store is closed • </Text>
            )}
            <Text style={styles.headerTimeText}>{currentDateTime}</Text>
          </View>
        </View>

        {initialLoading ? (
          <VendorOrdersSkeleton />
        ) : (
          <>
            {/* 1. Minimal High-Value Shopkeeper Overview */}
            <View style={styles.dailyContextCard}>
          {/* Top Row: Today's Income & Minimalist Break Button (Replaces Auto-settles 10 PM) */}
          <View style={styles.contextHeroRow}>
            <View>
              <Text style={styles.contextHeroLabel}>TODAY'S INCOME</Text>
              <View style={styles.contextIncomeRow}>
                <Text style={styles.contextIncomeSymbol}>₹</Text>
                <Text style={styles.contextIncomeValue}>
                  {todayIncome.toLocaleString('en-IN')}
                </Text>
              </View>
            </View>

            {/* Right Column: Clean Online/Offline Heading above Bigger Smooth Toggle Switch */}
            <TouchableOpacity
              style={styles.heroToggleWrapper}
              onPress={handleToggleStoreStatus}
              activeOpacity={0.85}
            >
              <View style={styles.statusHeadingRow}>
                <Text
                  style={[
                    styles.statusHeadingText,
                    { color: isStoreOpen ? '#15803D' : '#DC2626' },
                  ]}
                >
                  {isStoreOpen ? 'Online' : 'Offline'}
                </Text>
                <View
                  style={[
                    styles.statusDot,
                    { backgroundColor: isStoreOpen ? '#16A34A' : '#DC2626' },
                  ]}
                />
              </View>
              <Animated.View
                style={[
                  styles.bigSwitchTrack,
                  {
                    backgroundColor: switchAnim.interpolate({
                      inputRange: [0, 1],
                      outputRange: ['#DC2626', '#16A34A'],
                    }),
                  },
                ]}
              >
                <Animated.View
                  style={[
                    styles.bigSwitchThumb,
                    {
                      transform: [
                        {
                          translateX: switchAnim.interpolate({
                            inputRange: [0, 1],
                            outputRange: [0, 26],
                          }),
                        },
                      ],
                    },
                  ]}
                />
              </Animated.View>
            </TouchableOpacity>
          </View>

          {/* Subtle Divider */}
          <View style={styles.contextDivider} />

          {/* Bottom Row: 2 Essentials in Single-Line Format (Total Orders aligned with Today's Income | Total Deliveries) */}
          <View style={styles.contextMetricsRow}>
            {/* Metric 1: Total Orders - Left Aligned flush with TODAY'S INCOME */}
            <View style={styles.singleLineMetricBoxLeft}>
              <Ionicons name="receipt-outline" size={15} color="#000000" style={{ marginRight: 6 }} />
              <Text style={styles.singleLineLabel}>Today Orders:</Text>
              <Text style={styles.singleLineVal}>{todayOrdersCountMetric}</Text>
            </View>

            <View style={styles.contextMetricDivider} />

            {/* Metric 2: Today Deliveries - Right Aligned */}
            <TouchableOpacity
              style={styles.singleLineMetricBoxRight}
              onPress={() => handleSelectTab('delivered', 2)}
              activeOpacity={0.7}
            >
              <Ionicons name="bicycle-outline" size={16} color="#000000" style={{ marginRight: 6 }} />
              <Text style={styles.singleLineLabel}>Delivered:</Text>
              <Text style={styles.singleLineVal}>{todayDeliveredCountMetric}</Text>
            </TouchableOpacity>
          </View>
        </View>

        {/* 2. Three Clean Pipeline Tabs (To Pack, Ready, Delivered) */}
        <View style={styles.tabsContainer}>
          <Animated.View
            style={[
              styles.tabIndicator,
              {
                left: tabAnim.interpolate({
                  inputRange: [0, 1, 2],
                  outputRange: ['0.8%', '34.1%', '67.4%'],
                }),
              },
            ]}
          />
          {(
            [
              { key: 'to_pack', label: 'To Pack', count: toPackOrders.length },
              { key: 'ready', label: 'Ready', count: readyOrders.length },
              { key: 'delivered', label: 'Delivered', count: deliveredOrders.length },
            ] as const
          ).map((tab, idx) => {
            const isSelected = activeTab === tab.key;
            return (
              <TouchableOpacity
                key={tab.key}
                onPress={() => handleSelectTab(tab.key, idx)}
                activeOpacity={0.8}
                style={styles.tabBtn}
              >
                <Text style={[styles.tabLabel, isSelected && styles.tabLabelActive]}>
                  {tab.label}
                </Text>
                {tab.count > 0 && (
                  <View style={[styles.tabCountBadge, isSelected && styles.tabCountBadgeActive]}>
                    <Text style={[styles.tabCountText, isSelected && styles.tabCountTextActive]}>
                      {tab.count}
                    </Text>
                  </View>
                )}
              </TouchableOpacity>
            );
          })}
        </View>

        {/* 3. Empty State when Tab has No Orders */}
        {displayedOrders.length === 0 && (
          <View style={styles.emptyContainer}>
            <View style={styles.emptyIconCircle}>
              <Ionicons name="checkmark-circle-outline" size={32} color="#0F172A" />
            </View>
            <Text style={styles.emptyTitle}>
              {activeTab === 'to_pack'
                ? 'No Orders to Pack'
                : activeTab === 'ready'
                ? 'No Ready Orders'
                : 'No Delivered Orders Yet'}
            </Text>
            <Text style={styles.emptySubtitle}>
              {activeTab === 'to_pack'
                ? 'New customer orders will arrive here ready to accept and pack.'
                : activeTab === 'ready'
                ? 'Packed orders waiting for rider or out for pickup appear here.'
                : 'Completed deliveries will appear here automatically.'}
            </Text>
          </View>
        )}

        {/* 4. Minimal, High-Signal Order Cards */}
        {displayedOrders.map((order) => {
          const isPacking = order.status === 'packing';
          const isReady = order.status === 'ready';
          const isPickedUp = order.status === 'picked_up';
          const isDelivered = order.status === 'delivered';
          const isToPack = activeTab === 'to_pack';

          const pct = order.commissionPct ?? 10;
          const netPaise =
            typeof order.netPayoutPaise === 'number'
              ? order.netPayoutPaise
              : Math.round(order.subtotalPaise * (1 - pct / 100));
          const netPayout = Math.round(netPaise / 100);
          const displayCode = formatDisplayOrderCode(order.orderCode);
          const packedWeightText = formatPackWeight(order.packedWeightGrams);
          const isBusy = actionLoadingId === order.partId;
          const isExpanded = isToPack || Boolean(expandedOrderIds[order.partId]);

          const statusBadge = (() => {
            switch (order.status) {
              case 'pending':
                return { label: 'New', bg: '#ECFDF5', border: '#BBF7D0', text: '#047A36' };
              case 'accepted':
                return { label: 'Accepted', bg: '#EFF6FF', border: '#BFDBFE', text: '#1D4ED8' };
              case 'packing':
                return { label: 'Packing', bg: '#FFFBEB', border: '#FDE68A', text: '#B45309' };
              case 'ready':
                return { label: 'Awaiting Rider', bg: '#ECFDF5', border: '#BBF7D0', text: '#047A36' };
              case 'picked_up':
                return { label: 'With Rider', bg: '#EFF6FF', border: '#BFDBFE', text: '#1D4ED8' };
              case 'delivered':
                return { label: 'Delivered', bg: '#F0FDF4', border: '#BBF7D0', text: '#15803D' };
              default:
                return null;
            }
          })();

          const timeLabel = isDelivered && order.deliveredAt
            ? `Delivered ${formatOrderTime(order.deliveredAt)}`
            : isPickedUp && order.pickedUpAt
            ? `Picked ${formatOrderTime(order.pickedUpAt)}`
            : formatOrderTime(order.createdAt, order.slotTime);

          const riderLabel = order.driverName || order.riderName;
          const riderPillText =
            order.rideStatus === 'arriving' || order.rideStatus === 'in_progress'
              ? 'Rider Arriving'
              : riderLabel
              ? 'Rider Assigned'
              : 'Assigning Rider';
          const acceptRemaining =
            order.status === 'pending'
              ? formatAcceptRemaining(order.acceptDeadline, nowTickMs)
              : null;

          return (
            <View key={order.partId} style={[styles.orderCard, isReady && styles.orderCardReady]}>
              {/* Card Header: Order Code + Status Pill | Net Payout */}
              <View style={styles.cardHeaderRow}>
                <View style={{ flex: 1, marginRight: 12 }}>
                  <View style={styles.orderCodeRow}>
                    <Text style={styles.orderCodeText} numberOfLines={1}>
                      {displayCode}
                    </Text>
                    {statusBadge && (
                      <View
                        style={[
                          styles.statusTag,
                          { backgroundColor: statusBadge.bg, borderColor: statusBadge.border },
                        ]}
                      >
                        <Text style={[styles.statusTagText, { color: statusBadge.text }]}>
                          {statusBadge.label}
                        </Text>
                      </View>
                    )}
                    {acceptRemaining && (
                      <View
                        style={[
                          styles.statusTag,
                          { backgroundColor: '#FEF2F2', borderColor: '#FECACA' },
                        ]}
                      >
                        <Text style={[styles.statusTagText, { color: '#DC2626' }]}>
                          {acceptRemaining === 'Expiring' ? 'Expiring' : `${acceptRemaining} left`}
                        </Text>
                      </View>
                    )}
                    {order.paymentMode ? (
                      <View
                        style={[
                          styles.statusTag,
                          {
                            backgroundColor: order.paymentMode === 'uod' ? '#FFFBEB' : '#F1F5F9',
                            borderColor: order.paymentMode === 'uod' ? '#FDE68A' : '#E2E8F0',
                          },
                        ]}
                      >
                        <Text
                          style={[
                            styles.statusTagText,
                            { color: order.paymentMode === 'uod' ? '#B45309' : '#475569' },
                          ]}
                        >
                          {order.paymentMode === 'uod' ? 'COD' : 'Prepaid'}
                        </Text>
                      </View>
                    ) : null}
                  </View>

                  {/* Minimal Sub-header: Time & Relevant Meta (Rider or Item Count) */}
                  <View style={styles.slotRow}>
                    <View style={styles.orderTimeBadge}>
                      <Ionicons name="time-outline" size={12} color="#047A36" style={{ marginRight: 4 }} />
                      <Text style={styles.orderTimeBadgeText}>{timeLabel}</Text>
                    </View>

                    {isToPack ? (
                      <>
                        {order.slotTime ? (
                          <View style={styles.driverMetaRow}>
                            <Text style={styles.slotText} numberOfLines={1}>
                              {order.slotTime}
                            </Text>
                          </View>
                        ) : null}
                        {order.customerPhone ? (
                          <TouchableOpacity
                            style={styles.driverMetaRow}
                            onPress={() => handleCallPhone(order.customerPhone)}
                            activeOpacity={0.7}
                          >
                            <Ionicons name="call-outline" size={12} color="#047A36" style={{ marginRight: 4 }} />
                            <Text style={styles.slotText}>Customer</Text>
                          </TouchableOpacity>
                        ) : null}
                      </>
                    ) : riderLabel ? (
                      <TouchableOpacity
                        style={styles.driverMetaRow}
                        onPress={() => handleCallPhone(order.riderPhone)}
                        disabled={!order.riderPhone}
                        activeOpacity={0.7}
                      >
                        <Ionicons name="bicycle-outline" size={12} color="#047A36" style={{ marginRight: 4 }} />
                        <Text style={styles.slotText} numberOfLines={1}>
                          {riderLabel}
                        </Text>
                        {order.riderPhone ? (
                          <Ionicons name="call-outline" size={11} color="#047A36" style={{ marginLeft: 5 }} />
                        ) : null}
                      </TouchableOpacity>
                    ) : isReady ? (
                      <View style={styles.driverMetaRow}>
                        <Ionicons name="bicycle-outline" size={12} color="#64748B" style={{ marginRight: 4 }} />
                        <Text style={styles.slotText}>Finding rider...</Text>
                      </View>
                    ) : null}
                  </View>
                </View>

                {/* Net Payout */}
                <View style={styles.payoutBox}>
                  <Text style={styles.payoutAmountText}>₹{netPayout}</Text>
                </View>
              </View>

              {/* Items Section: Expanded for To Pack, Collapsible Summary for Ready & Delivered */}
              {!isToPack && (
                <TouchableOpacity
                  style={styles.itemsSummaryRow}
                  onPress={() => toggleExpandItems(order.partId)}
                  activeOpacity={0.75}
                >
                  <Text style={styles.itemsSummaryText} numberOfLines={1}>
                    {order.items.length} {order.items.length === 1 ? 'item' : 'items'}
                    {packedWeightText ? ` · ${packedWeightText}` : ''}
                    {order.items[0] ? ` · ${order.items[0].name}${order.items.length > 1 ? ` +${order.items.length - 1}` : ''}` : ''}
                  </Text>
                  <Ionicons
                    name={isExpanded ? 'chevron-up' : 'chevron-down'}
                    size={16}
                    color="#64748B"
                  />
                </TouchableOpacity>
              )}

              {isExpanded && order.items.length > 0 && (
                <View style={styles.itemsBox}>
                  {order.items.map((item, idx) => {
                    const isUnavailable = (item as any).status === 'unavailable';
                    const qtyBadge =
                      item.quantity > 1 ? `${item.quantity} × ${item.unit}` : item.unit;
                    return (
                      <View
                        key={item.id || idx}
                        style={[
                          styles.itemRow,
                          idx < order.items.length - 1 && styles.itemRowBorder,
                          isUnavailable && { opacity: 0.55 },
                        ]}
                      >
                        <View
                          style={[
                            styles.itemBullet,
                            isUnavailable && { backgroundColor: '#DC2626' },
                          ]}
                        />
                        <View style={styles.itemNameWrapper}>
                          <Text
                            style={[
                              styles.itemName,
                              isUnavailable && { textDecorationLine: 'line-through', color: '#64748B' },
                            ]}
                            numberOfLines={1}
                          >
                            {item.name}
                          </Text>
                        </View>
                        <View
                          style={[
                            styles.itemWeightBadge,
                            isUnavailable && { backgroundColor: '#FEE2E2' },
                          ]}
                        >
                          <Text
                            style={[
                              styles.itemWeightText,
                              isUnavailable && { color: '#DC2626' },
                            ]}
                          >
                            {isUnavailable ? 'Out of stock' : qtyBadge}
                          </Text>
                        </View>
                      </View>
                    );
                  })}
                </View>
              )}

              {/* Action / Status Footer */}
              {order.status === 'pending' && (() => {
                const isDeadlineExpired =
                  Boolean(order.acceptDeadline) &&
                  new Date(order.acceptDeadline!).getTime() <= nowTickMs;
                return (
                  <View style={styles.actionRow}>
                    <TouchableOpacity
                      style={[styles.missingItemBtn, isDeadlineExpired && { opacity: 0.45 }]}
                      activeOpacity={0.7}
                      disabled={isBusy || isDeadlineExpired}
                      onPress={() => handleRejectOrder(order)}
                    >
                      <Ionicons name="close-circle-outline" size={15} color="#DC2626" style={{ marginRight: 4 }} />
                      <Text style={styles.missingItemBtnText}>Reject</Text>
                    </TouchableOpacity>

                    <TouchableOpacity
                      style={[styles.primaryPackBtn, isDeadlineExpired && { opacity: 0.45 }]}
                      activeOpacity={0.85}
                      disabled={isBusy || isDeadlineExpired}
                      onPress={() => handleAcceptOrder(order)}
                    >
                      {isBusy ? (
                        <ActivityIndicator size="small" color="#FFFFFF" />
                      ) : (
                        <>
                          <Ionicons name="checkmark-circle-outline" size={16} color="#FFFFFF" style={{ marginRight: 6 }} />
                          <Text style={styles.primaryPackBtnText}>
                            {isDeadlineExpired ? 'Expired' : `Accept Order (${order.items.length})`}
                          </Text>
                        </>
                      )}
                    </TouchableOpacity>
                  </View>
                );
              })()}

              {order.status === 'accepted' && (
                <View style={styles.actionRow}>
                  <TouchableOpacity
                    style={styles.missingItemBtn}
                    activeOpacity={0.7}
                    disabled={isBusy}
                    onPress={() => handleReportShortage(order)}
                  >
                    <Ionicons name="alert-circle-outline" size={15} color="#DC2626" style={{ marginRight: 4 }} />
                    <Text style={styles.missingItemBtnText}>Shortage</Text>
                  </TouchableOpacity>

                  <TouchableOpacity
                    style={styles.primaryPackBtn}
                    activeOpacity={0.85}
                    onPress={() =>
                      navigation.navigate('VendorPack', {
                        partId: order.partId,
                        orderCode: displayCode,
                        items: order.items,
                        subtotalPaise: order.subtotalPaise,
                      })
                    }
                  >
                    <Ionicons name="cube-outline" size={16} color="#FFFFFF" style={{ marginRight: 6 }} />
                    <Text style={styles.primaryPackBtnText}>Start Packing ({order.items.length}) →</Text>
                  </TouchableOpacity>
                </View>
              )}

              {isPacking && (
                <View style={styles.actionRow}>
                  <TouchableOpacity
                    style={styles.missingItemBtn}
                    activeOpacity={0.7}
                    disabled={isBusy}
                    onPress={() => handleReportShortage(order)}
                  >
                    <Ionicons name="alert-circle-outline" size={15} color="#DC2626" style={{ marginRight: 4 }} />
                    <Text style={styles.missingItemBtnText}>Shortage</Text>
                  </TouchableOpacity>

                  <TouchableOpacity
                    style={styles.primaryPackBtn}
                    activeOpacity={0.85}
                    onPress={() =>
                      navigation.navigate('VendorPack', {
                        partId: order.partId,
                        orderCode: displayCode,
                        items: order.items,
                        subtotalPaise: order.subtotalPaise,
                      })
                    }
                  >
                    <Ionicons name="scale-outline" size={16} color="#FFFFFF" style={{ marginRight: 6 }} />
                    <Text style={styles.primaryPackBtnText}>Continue Packing →</Text>
                  </TouchableOpacity>
                </View>
              )}

              {isReady && (
                <View>
                  <View style={styles.readyStatusStrip}>
                    <View style={styles.readyStatusLeft}>
                      <Ionicons name="checkmark-circle" size={18} color="#047A36" style={{ marginRight: 6 }} />
                      <View>
                        <Text style={styles.readyStatusTitle}>
                          Packed & Sealed{packedWeightText ? ` · ${packedWeightText}` : ''}
                        </Text>
                        {order.sealQr ? (
                          <Text style={styles.readyStatusSub}>Seal: {order.sealQr}</Text>
                        ) : null}
                      </View>
                    </View>
                    <View style={styles.riderPill}>
                      <Ionicons name="bicycle-outline" size={13} color="#047A36" style={{ marginRight: 4 }} />
                      <Text style={styles.riderPillText}>{riderPillText}</Text>
                    </View>
                  </View>
                  {order.pickupOtp ? (
                    <View style={styles.pickupOtpBox}>
                      <View style={{ flex: 1 }}>
                        <Text style={styles.pickupOtpLabel}>SHOP PICKUP OTP FOR RIDER</Text>
                        <Text style={styles.pickupOtpHint}>Verify this code before handing over parcel</Text>
                      </View>
                      <Text style={styles.pickupOtpCode}>{order.pickupOtp}</Text>
                    </View>
                  ) : null}
                </View>
              )}

              {isPickedUp && (
                <View style={styles.readyStatusStrip}>
                  <View style={styles.readyStatusLeft}>
                    <Ionicons name="bicycle" size={18} color="#1D4ED8" style={{ marginRight: 6 }} />
                    <View>
                      <Text style={[styles.readyStatusTitle, { color: '#1D4ED8' }]}>
                        Picked Up by Rider
                      </Text>
                      {order.sealQr ? (
                        <Text style={[styles.readyStatusSub, { color: '#1E40AF' }]}>Seal: {order.sealQr}</Text>
                      ) : null}
                    </View>
                  </View>
                  <View style={[styles.riderPill, { backgroundColor: '#DBEAFE' }]}>
                    <Text style={[styles.riderPillText, { color: '#1D4ED8' }]}>On the Way</Text>
                  </View>
                </View>
              )}

              {isDelivered && (
                <View style={styles.deliveredStatusStrip}>
                  <View style={styles.deliveredLeft}>
                    <Ionicons name="checkmark-done" size={16} color="#15803D" style={{ marginRight: 6 }} />
                    <Text style={styles.deliveredText}>Delivered</Text>
                  </View>
                  <Text style={styles.settledText}>
                    {order.settlementStatus === 'settled' ? 'Settled' : 'Pending 9:30 PM Batch'}
                  </Text>
                </View>
              )}
            </View>
          );
        })}

        {/* 5. Minimal Quick Shortcut to Stock */}
        <TouchableOpacity
          style={styles.quickStockLink}
          activeOpacity={0.8}
          onPress={() => navigation.navigate('VendorStock')}
        >
          <Ionicons name="layers-outline" size={17} color="#0F172A" style={{ marginRight: 6 }} />
          <Text style={styles.quickStockLinkText}>Update Store Stock →</Text>
        </TouchableOpacity>
          </>
        )}
      </ScrollView>

      {/* Minimal Store Break Selection Modal */}
      <Modal
        visible={showBreakModal}
        transparent
        animationType="fade"
        statusBarTranslucent
        onRequestClose={() => setShowBreakModal(false)}
      >
        <View style={styles.modalBackdrop}>
          <TouchableOpacity
            style={StyleSheet.absoluteFill}
            activeOpacity={1}
            onPress={() => setShowBreakModal(false)}
          />
          <View
            style={[
              styles.breakSheet,
              { paddingBottom: Math.max(insets.bottom, 20) + 12 },
            ]}
          >
            <View style={styles.breakSheetHandle} />
            <View style={styles.breakHeaderRow}>
              <View style={{ flex: 1 }}>
                <Text style={styles.breakSheetTitle}>Store Break</Text>
                <Text style={styles.breakSheetSub}>
                  Temporarily pause pickups while you are away from store
                </Text>
              </View>
              <TouchableOpacity
                style={styles.modalCloseBtn}
                onPress={() => setShowBreakModal(false)}
                hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
              >
                <Ionicons name="close" size={20} color="#64748B" />
              </TouchableOpacity>
            </View>

            {isOnBreak && (
              <View style={styles.activeBreakBanner}>
                <Ionicons name="cafe" size={22} color="#D97706" style={{ marginRight: 10 }} />
                <View style={{ flex: 1 }}>
                  <Text style={styles.activeBreakTitle}>Store Currently on Break</Text>
                  <Text style={styles.activeBreakSub}>
                    Break ends in ~{breakMinutesLeft} minutes.
                  </Text>
                </View>
              </View>
            )}

            <Text style={styles.breakDurationLabel}>
              {isOnBreak ? 'EXTEND BREAK DURATION' : 'SELECT BREAK DURATION'}
            </Text>

            <View style={styles.breakOptionsRow}>
              {[
                { mins: 15, label: '15 m', sub: 'Quick tea' },
                { mins: 30, label: '30 m', sub: 'Lunch break' },
                { mins: 60, label: '1 hr', sub: 'Mandi run' },
                { mins: 120, label: '2 hr', sub: 'Stock trip' },
              ].map((opt) => (
                <TouchableOpacity
                  key={opt.mins}
                  style={styles.breakOptionBtn}
                  onPress={() => handleApplyBreak(opt.mins)}
                  activeOpacity={0.8}
                >
                  <Text style={styles.breakOptionMins}>{opt.label}</Text>
                  <Text style={styles.breakOptionDesc}>{opt.sub}</Text>
                </TouchableOpacity>
              ))}
            </View>

            {isOnBreak && (
              <TouchableOpacity
                style={styles.resumeStoreBtn}
                onPress={handleEndBreak}
                activeOpacity={0.85}
              >
                <Ionicons name="play" size={16} color="#FFFFFF" style={{ marginRight: 6 }} />
                <Text style={styles.resumeStoreBtnText}>End Break & Resume Store</Text>
              </TouchableOpacity>
            )}
          </View>
        </View>
      </Modal>

      {/* Shortage Item Picker Modal */}
      <Modal
        visible={Boolean(shortageOrder)}
        transparent
        animationType="fade"
        statusBarTranslucent
        onRequestClose={() => setShortageOrder(null)}
      >
        <View style={[styles.modalBackdrop, keyboardHeight > 0 && { paddingBottom: keyboardHeight }]}>
          <TouchableOpacity
            style={StyleSheet.absoluteFill}
            activeOpacity={1}
            onPress={() => setShortageOrder(null)}
          />
          <View
            style={[
              styles.breakSheet,
              {
                paddingBottom:
                  keyboardHeight > 0 ? 16 : Math.max(insets.bottom, 20) + 12,
              },
            ]}
          >
            <View style={styles.breakSheetHandle} />
            <View style={styles.breakHeaderRow}>
              <View style={{ flex: 1 }}>
                <Text style={styles.breakSheetTitle}>Report Item Shortage</Text>
                <Text style={styles.breakSheetSub}>
                  {shortageOrder ? formatDisplayOrderCode(shortageOrder.orderCode) : ''} · Tap missing item(s)
                </Text>
              </View>
              <TouchableOpacity
                style={styles.modalCloseBtn}
                onPress={() => setShortageOrder(null)}
              >
                <Ionicons name="close" size={20} color="#64748B" />
              </TouchableOpacity>
            </View>

            <ScrollView style={{ maxHeight: 220, marginBottom: 12 }}>
              {(shortageOrder?.items || []).map((item, idx) => {
                const key = String(item.id || idx);
                const checked = Boolean(shortageItemIds[key]);
                return (
                  <TouchableOpacity
                    key={key}
                    onPress={() => toggleShortageItem(key)}
                    style={[
                      styles.shortageItemRow,
                      checked && styles.shortageItemRowActive,
                    ]}
                    activeOpacity={0.75}
                  >
                    <Ionicons
                      name={checked ? 'checkbox' : 'square-outline'}
                      size={20}
                      color={checked ? '#DC2626' : '#64748B'}
                    />
                    <Text style={styles.shortageItemName} numberOfLines={2}>
                      {item.name} ({item.quantity} × {item.unit})
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </ScrollView>

            <TextInput
              value={shortageNote}
              onChangeText={setShortageNote}
              placeholder="Optional note (e.g. out of stock today)"
              placeholderTextColor="#94A3B8"
              style={styles.shortageNoteInput}
            />

            <TouchableOpacity
              style={[styles.resumeStoreBtn, { backgroundColor: '#DC2626' }]}
              onPress={handleSubmitShortage}
              disabled={Boolean(actionLoadingId)}
              activeOpacity={0.85}
            >
              <Text style={styles.resumeStoreBtnText}>
                {actionLoadingId ? 'Sending Alert...' : 'Confirm Shortage Alert'}
              </Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>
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
  notifPermBar: {
    backgroundColor: '#065F46',
    borderRadius: 12,
    paddingHorizontal: 14,
    paddingVertical: 10,
    marginTop: 6,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  notifPermLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    flex: 1,
    gap: 8,
    paddingRight: 8,
  },
  notifPermText: {
    fontFamily: 'PlusJakartaSans-Medium',
    fontSize: 12.5,
    lineHeight: 16,
    includeFontPadding: false,
    textAlignVertical: 'center',
    color: '#FFFFFF',
    flexShrink: 1,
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
  headerTimeText: {
    fontFamily: 'PlusJakartaSans-Regular',
    fontSize: 13.5,
    color: '#334155',
    letterSpacing: -0.1,
  },
  headerRightCol: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    justifyContent: 'flex-end',
  },
  storeClosedText: {
    fontFamily: 'PlusJakartaSans-SemiBold',
    fontSize: 13,
    color: '#DC2626',
  },

  // Minimal High-Value Shopkeeper Overview Card
  dailyContextCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 18,
    borderWidth: 1.5,
    borderColor: '#E2E8F0',
    padding: 16,
    marginBottom: 16,
    shadowColor: '#000000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.04,
    shadowRadius: 6,
    elevation: 2,
  },
  contextHeroRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    marginBottom: 12,
  },
  contextHeroLabel: {
    fontFamily: 'PlusJakartaSans-Medium',
    fontSize: 11.5,
    color: '#64748B',
    letterSpacing: 0.6,
    marginBottom: 2,
  },
  contextIncomeRow: {
    flexDirection: 'row',
    alignItems: 'baseline',
  },
  contextIncomeSymbol: {
    fontFamily: 'PlusJakartaSans-Regular',
    fontSize: 21,
    color: '#0F172A',
    marginRight: 2,
  },
  contextIncomeValue: {
    fontFamily: 'PlusJakartaSans-Regular',
    fontSize: 31,
    color: '#0F172A',
    letterSpacing: -0.5,
  },
  heroToggleWrapper: {
    alignItems: 'flex-start',
    justifyContent: 'flex-start',
  },
  statusHeadingRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 6,
  },
  statusDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    marginLeft: 6,
  },
  statusHeadingText: {
    fontFamily: 'PlusJakartaSans-Medium',
    fontSize: 12.5,
    lineHeight: 16,
    includeFontPadding: false,
    textAlignVertical: 'center',
    letterSpacing: 0.4,
  },
  bigSwitchTrack: {
    width: 58,
    height: 32,
    borderRadius: 16,
    padding: 3,
    justifyContent: 'center',
  },
  bigSwitchThumb: {
    width: 26,
    height: 26,
    borderRadius: 13,
    backgroundColor: '#FFFFFF',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.18,
    shadowRadius: 3,
    elevation: 3,
  },
  breakBtnPill: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#F8FAFC',
    borderWidth: 1.5,
    borderColor: '#CBD5E1',
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 12,
    flexShrink: 0,
  },
  breakBtnPillActive: {
    backgroundColor: '#FEF3C7',
    borderColor: '#FDE68A',
  },
  breakBtnText: {
    fontFamily: 'PlusJakartaSans-Medium',
    fontSize: 12,
    lineHeight: 15,
    includeFontPadding: false,
    textAlignVertical: 'center',
    color: '#1E293B',
  },
  breakBtnTextActive: {
    color: '#B45309',
  },
  contextDivider: {
    height: 1,
    backgroundColor: '#E2E8F0',
    marginBottom: 12,
  },
  contextMetricsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  singleLineMetricBoxLeft: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'flex-start',
    paddingVertical: 2,
  },
  singleLineMetricBoxRight: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'flex-end',
    paddingVertical: 2,
  },
  singleLineMetricBox: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 2,
  },
  singleLineLabel: {
    fontFamily: 'PlusJakartaSans-Regular',
    fontSize: 13,
    lineHeight: 16,
    includeFontPadding: false,
    textAlignVertical: 'center',
    color: '#334155',
    marginRight: 4,
  },
  singleLineVal: {
    fontFamily: 'PlusJakartaSans-Medium',
    fontSize: 14.5,
    lineHeight: 18,
    includeFontPadding: false,
    textAlignVertical: 'center',
    color: '#0F172A',
  },
  contextMetricDivider: {
    width: 1.5,
    height: 20,
    backgroundColor: '#CBD5E1',
    marginHorizontal: 8,
  },

  // Segmented Tabs Bar
  tabsContainer: {
    flexDirection: 'row',
    backgroundColor: '#F1F5F9',
    borderRadius: 14,
    padding: 3,
    marginBottom: 16,
    position: 'relative',
    height: 48,
  },
  tabIndicator: {
    position: 'absolute',
    top: 3,
    bottom: 3,
    width: '31.8%',
    backgroundColor: '#FFFFFF',
    borderRadius: 11,
    shadowColor: '#000000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.08,
    shadowRadius: 3,
    elevation: 2,
  },
  tabBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    zIndex: 1,
    paddingHorizontal: 2,
  },
  tabLabel: {
    fontFamily: 'PlusJakartaSans-Medium',
    fontSize: 13,
    lineHeight: 16,
    includeFontPadding: false,
    textAlignVertical: 'center',
    color: '#475569',
  },
  tabLabelActive: {
    fontFamily: 'PlusJakartaSans-SemiBold',
    color: '#047A36',
  },
  tabCountBadge: {
    backgroundColor: '#E2E8F0',
    paddingHorizontal: 6,
    paddingVertical: 2.5,
    borderRadius: 8,
    marginLeft: 4,
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },
  tabCountBadgeActive: {
    backgroundColor: '#ECFDF5',
  },
  tabCountText: {
    fontFamily: 'PlusJakartaSans-Medium',
    fontSize: 11.5,
    lineHeight: 14,
    includeFontPadding: false,
    textAlignVertical: 'center',
    color: '#1E293B',
  },
  tabCountTextActive: {
    color: '#047A36',
  },

  // Empty State
  emptyContainer: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 48,
    paddingHorizontal: 24,
    backgroundColor: '#F8FAFC',
    borderRadius: 18,
    borderWidth: 1.5,
    borderColor: '#E2E8F0',
    borderStyle: 'dashed',
    marginBottom: 16,
  },
  emptyIconCircle: {
    width: 56,
    height: 56,
    borderRadius: 28,
    backgroundColor: '#ECFDF5',
    borderWidth: 1.5,
    borderColor: '#BBF7D0',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 12,
  },
  emptyTitle: {
    fontFamily: 'PlusJakartaSans-SemiBold',
    fontSize: 16,
    color: '#111117',
    marginBottom: 4,
    textAlign: 'center',
  },
  emptySubtitle: {
    fontSize: 12.5,
    color: '#64748B',
    textAlign: 'center',
    lineHeight: 18,
  },

  // Order Card
  orderCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 18,
    padding: 16,
    marginBottom: 14,
    borderWidth: 1.5,
    borderColor: '#E2E8F0',
    shadowColor: '#000000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.05,
    shadowRadius: 6,
    elevation: 2,
  },
  orderCardReady: {
    borderColor: '#BBF7D0',
  },
  cardHeaderRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    marginBottom: 12,
  },
  orderCodeRow: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: 8,
  },
  orderCodeText: {
    fontFamily: 'PlusJakartaSans-SemiBold',
    fontSize: 17.5,
    color: '#0F172A',
    letterSpacing: -0.3,
  },
  statusTag: {
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 6,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },
  statusTagText: {
    fontFamily: 'PlusJakartaSans-SemiBold',
    fontSize: 11,
    lineHeight: 14,
    includeFontPadding: false,
    textAlignVertical: 'center',
  },
  itemsSummaryRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: '#F8FAFC',
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 9,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    marginBottom: 12,
  },
  itemsSummaryText: {
    flex: 1,
    fontFamily: 'PlusJakartaSans-Medium',
    fontSize: 13,
    color: '#334155',
    marginRight: 8,
  },
  slotRow: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: 8,
    marginTop: 6,
  },
  orderTimeBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#ECFDF5',
    borderWidth: 1,
    borderColor: '#BBF7D0',
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 8,
    flexShrink: 0,
  },
  orderTimeBadgeText: {
    fontFamily: 'PlusJakartaSans-SemiBold',
    fontSize: 11.5,
    lineHeight: 14,
    includeFontPadding: false,
    textAlignVertical: 'center',
    color: '#047A36',
  },
  driverMetaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#F1F5F9',
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 8,
    flexShrink: 0,
  },
  slotText: {
    fontFamily: 'PlusJakartaSans-Medium',
    fontSize: 12,
    lineHeight: 15,
    includeFontPadding: false,
    textAlignVertical: 'center',
    color: '#334155',
  },
  payoutBox: {
    alignItems: 'flex-end',
    justifyContent: 'center',
  },
  payoutAmountText: {
    fontFamily: 'PlusJakartaSans-SemiBold',
    fontSize: 21,
    color: '#047A36',
    letterSpacing: -0.3,
  },
  payoutSubText: {
    fontFamily: 'PlusJakartaSans-Medium',
    fontSize: 11.5,
    color: '#15803D',
    marginTop: 1,
  },

  // Items Box
  itemsBox: {
    backgroundColor: '#F8FAFC',
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    marginBottom: 14,
  },
  itemRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 9,
  },
  itemRowBorder: {
    borderBottomWidth: 1,
    borderBottomColor: '#E2E8F0',
  },
  itemBullet: {
    width: 6,
    height: 6,
    borderRadius: 3,
    backgroundColor: '#047A36',
    marginRight: 10,
  },
  itemNameWrapper: {
    flex: 1,
    marginRight: 8,
  },
  itemName: {
    fontFamily: 'PlusJakartaSans-Regular',
    fontSize: 15,
    color: '#0F172A',
  },
  itemWeightBadge: {
    backgroundColor: '#FFFFFF',
    borderWidth: 1.5,
    borderColor: '#CBD5E1',
    paddingHorizontal: 8,
    paddingVertical: 3.5,
    borderRadius: 6,
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },
  itemWeightText: {
    fontFamily: 'PlusJakartaSans-Regular',
    fontSize: 14.5,
    lineHeight: 18,
    includeFontPadding: false,
    textAlignVertical: 'center',
    color: '#334155',
  },

  // Action Buttons
  actionRow: {
    flexDirection: 'row',
    gap: 10,
    alignItems: 'center',
  },
  missingItemBtn: {
    flex: 0.35,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#FEF2F2',
    borderWidth: 1.5,
    borderColor: '#FECACA',
    height: 48,
    borderRadius: 12,
  },
  missingItemBtnText: {
    fontFamily: 'PlusJakartaSans-Medium',
    fontSize: 14,
    lineHeight: 18,
    includeFontPadding: false,
    textAlignVertical: 'center',
    color: '#DC2626',
  },
  primaryPackBtn: {
    flex: 0.65,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#047A36',
    height: 48,
    borderRadius: 12,
    shadowColor: '#047A36',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.16,
    shadowRadius: 4,
    elevation: 2,
  },
  primaryPackBtnFull: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#047A36',
    height: 48,
    borderRadius: 12,
    shadowColor: '#047A36',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.16,
    shadowRadius: 4,
    elevation: 2,
  },
  primaryPackBtnText: {
    fontFamily: 'PlusJakartaSans-Medium',
    fontSize: 14.5,
    lineHeight: 18,
    includeFontPadding: false,
    textAlignVertical: 'center',
    color: '#FFFFFF',
    letterSpacing: -0.1,
  },

  // Ready & Delivered Status Strips
  readyStatusStrip: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: '#F0FDF4',
    borderWidth: 1.5,
    borderColor: '#BBF7D0',
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 10,
  },
  readyStatusLeft: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  readyStatusTitle: {
    fontFamily: 'PlusJakartaSans-SemiBold',
    fontSize: 12.5,
    color: '#047A36',
  },
  readyStatusSub: {
    fontSize: 11,
    color: '#15803D',
    marginTop: 1,
  },
  riderPill: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#DCFCE7',
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 8,
    flexShrink: 0,
  },
  riderPillText: {
    fontSize: 10.5,
    lineHeight: 13,
    includeFontPadding: false,
    textAlignVertical: 'center',
    fontFamily: 'PlusJakartaSans-SemiBold',
    color: '#047A36',
  },
  deliveredStatusStrip: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: '#F8FAFC',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 10,
  },
  deliveredLeft: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  deliveredText: {
    fontSize: 12,
    lineHeight: 15,
    includeFontPadding: false,
    textAlignVertical: 'center',
    fontFamily: 'PlusJakartaSans-SemiBold',
    color: '#334155',
  },
  settledText: {
    fontSize: 11,
    lineHeight: 14,
    includeFontPadding: false,
    textAlignVertical: 'center',
    fontFamily: 'PlusJakartaSans-SemiBold',
    color: '#047A36',
  },

  // Quick Shortcut to Stock
  quickStockLink: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#FFFFFF',
    borderWidth: 1.5,
    borderColor: '#E2E8F0',
    borderRadius: 14,
    height: 44,
    marginTop: 6,
    marginBottom: 20,
  },
  quickStockLinkText: {
    fontFamily: 'PlusJakartaSans-SemiBold',
    fontSize: 12.5,
    lineHeight: 16,
    includeFontPadding: false,
    textAlignVertical: 'center',
    color: '#047A36',
  },

  // Break Modal Styles
  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.45)',
    justifyContent: 'flex-end',
  },
  breakSheet: {
    backgroundColor: '#FFFFFF',
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    paddingTop: 10,
    paddingHorizontal: 20,
    paddingBottom: Platform.OS === 'ios' ? 34 : 24,
    shadowColor: '#000000',
    shadowOffset: { width: 0, height: -4 },
    shadowOpacity: 0.1,
    shadowRadius: 12,
    elevation: 8,
  },
  breakSheetHandle: {
    width: 36,
    height: 4,
    borderRadius: 2,
    backgroundColor: '#E2E8F0',
    alignSelf: 'center',
    marginBottom: 12,
  },
  breakHeaderRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    marginBottom: 16,
  },
  breakSheetTitle: {
    fontFamily: 'PlusJakartaSans-SemiBold',
    fontSize: 20,
    color: '#0F172A',
  },
  breakSheetSub: {
    fontSize: 12.5,
    color: '#64748B',
    marginTop: 2,
  },
  modalCloseBtn: {
    width: 30,
    height: 30,
    borderRadius: 15,
    backgroundColor: '#F1F5F9',
    alignItems: 'center',
    justifyContent: 'center',
    marginLeft: 10,
  },
  activeBreakBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#FFFBEB',
    borderWidth: 1.5,
    borderColor: '#FDE68A',
    borderRadius: 14,
    padding: 12,
    marginBottom: 16,
  },
  activeBreakTitle: {
    fontFamily: 'PlusJakartaSans-SemiBold',
    fontSize: 14,
    color: '#92400E',
  },
  activeBreakSub: {
    fontSize: 12,
    color: '#B45309',
    marginTop: 1,
  },
  breakDurationLabel: {
    fontSize: 11,
    fontFamily: 'PlusJakartaSans-SemiBold',
    color: '#64748B',
    letterSpacing: 0.5,
    marginBottom: 10,
  },
  breakOptionsRow: {
    flexDirection: 'row',
    gap: 8,
    marginBottom: 16,
  },
  breakOptionBtn: {
    flex: 1,
    backgroundColor: '#F8FAFC',
    borderWidth: 1.5,
    borderColor: '#E2E8F0',
    borderRadius: 14,
    paddingVertical: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  breakOptionMins: {
    fontFamily: 'PlusJakartaSans-SemiBold',
    fontSize: 16,
    lineHeight: 20,
    includeFontPadding: false,
    textAlignVertical: 'center',
    color: '#0F172A',
    marginBottom: 2,
  },
  breakOptionDesc: {
    fontSize: 10.5,
    lineHeight: 13,
    includeFontPadding: false,
    textAlignVertical: 'center',
    fontFamily: 'PlusJakartaSans-Medium',
    color: '#64748B',
  },
  resumeStoreBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#047A36',
    borderRadius: 14,
    height: 48,
    marginTop: 4,
  },
  resumeStoreBtnText: {
    fontFamily: 'PlusJakartaSans-SemiBold',
    fontSize: 14.5,
    lineHeight: 18,
    includeFontPadding: false,
    textAlignVertical: 'center',
    color: '#FFFFFF',
  },
  pickupOtpBox: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: 8,
    backgroundColor: '#ECFDF5',
    borderWidth: 1.5,
    borderColor: '#6EE7B7',
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 9,
  },
  pickupOtpLabel: {
    fontFamily: 'PlusJakartaSans-Bold',
    fontSize: 11,
    color: '#065F46',
    letterSpacing: 0.4,
  },
  pickupOtpHint: {
    fontFamily: 'PlusJakartaSans-Regular',
    fontSize: 11,
    color: '#047857',
    marginTop: 1,
  },
  pickupOtpCode: {
    fontFamily: 'PlusJakartaSans-Bold',
    fontSize: 20,
    lineHeight: 24,
    includeFontPadding: false,
    textAlignVertical: 'center',
    letterSpacing: 3,
    color: '#064E3B',
  },
  shortageItemRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingVertical: 10,
    paddingHorizontal: 10,
    borderRadius: 10,
    backgroundColor: '#F8FAFC',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    marginBottom: 8,
  },
  shortageItemRowActive: {
    backgroundColor: '#FEF2F2',
    borderColor: '#FECACA',
  },
  shortageItemName: {
    flex: 1,
    fontFamily: 'PlusJakartaSans-Medium',
    fontSize: 13.5,
    color: '#0F172A',
  },
  shortageNoteInput: {
    backgroundColor: '#F8FAFC',
    borderWidth: 1,
    borderColor: '#CBD5E1',
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 13.5,
    fontFamily: 'PlusJakartaSans-Regular',
    color: '#0F172A',
    marginBottom: 12,
  },
});
