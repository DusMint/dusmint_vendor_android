import { NativeModules, PermissionsAndroid, Platform, Vibration } from 'react-native';
import { dusmintApi } from '../api-client/client';

const GENERAL_CHANNEL_ID = 'riksho_general';

type NewOrderSignalListener = (data?: Record<string, string>) => void;
const listeners = new Set<NewOrderSignalListener>();

export function addNewOrderPushListener(cb: NewOrderSignalListener): () => void {
  listeners.add(cb);
  return () => {
    listeners.delete(cb);
  };
}

export function emitNewOrderPushSignal(data?: Record<string, string>) {
  listeners.forEach((cb) => {
    try {
      cb(data);
    } catch {}
  });
}

function getFirebaseMessaging(): any | null {
  try {
    // Guard against older native binaries that don't include RNFBApp/RNFBMessaging yet
    if (!NativeModules?.RNFBAppModule || !NativeModules?.RNFBMessagingModule) {
      return null;
    }
    // eslint-disable-next-line @typescript-eslint/no-var-requires
    const mod = require('@react-native-firebase/messaging');
    return mod?.default || mod;
  } catch {
    return null;
  }
}

function getExpoNotifications(): any | null {
  try {
    // eslint-disable-next-line @typescript-eslint/no-var-requires
    return require('expo-notifications');
  } catch {
    return null;
  }
}

let handlerConfigured = false;
export function configureNotificationBehavior() {
  if (handlerConfigured) return;
  handlerConfigured = true;
  const Notifications = getExpoNotifications();
  if (!Notifications?.setNotificationHandler) return;
  try {
    Notifications.setNotificationHandler({
      handleNotification: async () => ({
        shouldShowAlert: true,
        shouldPlaySound: true,
        shouldSetBadge: true,
        shouldShowBanner: true,
        shouldShowList: true,
      }),
    });
  } catch {}
}

export async function ensureVendorNotificationChannels() {
  if (Platform.OS !== 'android') return;
  const Notifications = getExpoNotifications();
  if (!Notifications?.setNotificationChannelAsync) return;
  try {
    await Notifications.setNotificationChannelAsync(GENERAL_CHANNEL_ID, {
      name: 'Dusmint Partner Orders',
      importance: Notifications.AndroidImportance?.HIGH ?? 4,
      vibrationPattern: [0, 400, 200, 400],
      lightColor: '#047A36',
      sound: 'default',
    });
  } catch {}
}

let backgroundRegistered = false;
export function registerVendorBackgroundMessageHandler() {
  if (backgroundRegistered) return;
  backgroundRegistered = true;
  const messaging = getFirebaseMessaging();
  if (!messaging) return;
  try {
    messaging().setBackgroundMessageHandler(async (remoteMessage: any) => {
      const data = remoteMessage?.data || {};
      if (data.type === 'dusmint_new_order') {
        emitNewOrderPushSignal(data);
      }
    });
  } catch {}
}

export async function registerVendorPushToken(
  authToken?: string | null,
  vendorId?: string | null
): Promise<void> {
  if (!authToken) return;
  const messaging = getFirebaseMessaging();
  const Notifications = getExpoNotifications();

  try {
    configureNotificationBehavior();
    await ensureVendorNotificationChannels();

    if (Platform.OS === 'android' && Platform.Version >= 33) {
      await PermissionsAndroid.request(PermissionsAndroid.PERMISSIONS.POST_NOTIFICATIONS).catch(() => {});
    }

    if (Notifications?.requestPermissionsAsync) {
      await Notifications.requestPermissionsAsync().catch(() => {});
    }

    if (!messaging) return;

    await messaging().requestPermission().catch(() => {});
    const fcmToken: string | null = await messaging().getToken().catch(() => null);
    if (!fcmToken) return;

    await dusmintApi.registerPushToken(
      fcmToken,
      Platform.OS === 'ios' ? 'ios' : 'android',
      'dusmint_vendor',
      vendorId || undefined
    );

    await messaging().subscribeToTopic('all_users').catch(() => {});
    await messaging().subscribeToTopic('dusmint_partners').catch(() => {});
    if (vendorId) {
      await messaging().subscribeToTopic(`vendor_${vendorId}`).catch(() => {});
    }
  } catch (err) {
    console.warn('[VendorPush] Registration failed:', err);
  }
}

export function attachVendorPushListeners(onOpenOrders?: () => void): () => void {
  const messaging = getFirebaseMessaging();
  const Notifications = getExpoNotifications();
  const cleanups: Array<() => void> = [];

  if (messaging) {
    try {
      const unsubOnMessage = messaging().onMessage(async (remoteMessage: any) => {
        const data = (remoteMessage?.data || {}) as Record<string, string>;
        const title = remoteMessage?.notification?.title || 'New Order Received';
        const body = remoteMessage?.notification?.body || 'Tap to view & pack order.';

        if (data.type === 'dusmint_new_order') {
          try {
            Vibration.vibrate([0, 400, 200, 400]);
          } catch {}
          emitNewOrderPushSignal(data);
        }

        // Present local foreground banner using the same channel
        if (Notifications?.scheduleNotificationAsync) {
          await Notifications.scheduleNotificationAsync({
            content: {
              title,
              body,
              data,
              sound: 'default',
            },
            trigger: null,
          }).catch(() => {});
        }
      });
      cleanups.push(unsubOnMessage);

      const unsubOpened = messaging().onNotificationOpenedApp((remoteMessage: any) => {
        const data = remoteMessage?.data || {};
        if (data.type === 'dusmint_new_order') {
          emitNewOrderPushSignal(data);
          onOpenOrders?.();
        }
      });
      cleanups.push(unsubOpened);

      const unsubRefresh = messaging().onTokenRefresh(async (newToken: string) => {
        try {
          await dusmintApi.registerPushToken(
            newToken,
            Platform.OS === 'ios' ? 'ios' : 'android',
            'dusmint_vendor'
          );
        } catch {}
      });
      cleanups.push(unsubRefresh);

      messaging()
        .getInitialNotification()
        .then((remoteMessage: any) => {
          const data = remoteMessage?.data || {};
          if (data.type === 'dusmint_new_order') {
            emitNewOrderPushSignal(data);
            onOpenOrders?.();
          }
        })
        .catch(() => {});
    } catch {}
  }

  if (Notifications?.addNotificationResponseReceivedListener) {
    try {
      const sub = Notifications.addNotificationResponseReceivedListener((response: any) => {
        const data = response?.notification?.request?.content?.data || {};
        if (data.type === 'dusmint_new_order') {
          emitNewOrderPushSignal(data);
          onOpenOrders?.();
        }
      });
      cleanups.push(() => sub?.remove?.());
    } catch {}
  }

  return () => {
    cleanups.forEach((fn) => {
      try {
        fn();
      } catch {}
    });
  };
}
