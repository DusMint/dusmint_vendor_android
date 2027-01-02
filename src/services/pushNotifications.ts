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

function getFirebaseMessagingModule(): {
  mod: any;
  instance: any;
} | null {
  try {
    // Guard against older native binaries that don't include RNFBApp/RNFBMessaging yet
    if (!NativeModules?.RNFBAppModule || !NativeModules?.RNFBMessagingModule) {
      return null;
    }
    // eslint-disable-next-line @typescript-eslint/no-var-requires
    const mod = require('@react-native-firebase/messaging');
    if (typeof mod?.getMessaging === 'function') {
      const instance = mod.getMessaging();
      return { mod, instance };
    }
    const legacyFn = mod?.default || mod;
    if (typeof legacyFn === 'function') {
      return { mod: null, instance: legacyFn() };
    }
    return null;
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
  const fb = getFirebaseMessagingModule();
  if (!fb) return;
  try {
    const handler = async (remoteMessage: any) => {
      const data = remoteMessage?.data || {};
      if (data.type === 'dusmint_new_order') {
        emitNewOrderPushSignal(data);
      }
    };
    if (fb.mod?.setBackgroundMessageHandler) {
      fb.mod.setBackgroundMessageHandler(fb.instance, handler);
    } else {
      fb.instance.setBackgroundMessageHandler(handler);
    }
  } catch {}
}

export async function registerVendorPushToken(
  authToken?: string | null,
  vendorId?: string | null
): Promise<void> {
  if (!authToken) return;
  const fb = getFirebaseMessagingModule();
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

    if (!fb) return;

    await (
      fb.mod?.requestPermission
        ? fb.mod.requestPermission(fb.instance)
        : fb.instance.requestPermission()
    ).catch(() => {});

    const fcmToken: string | null = await (
      fb.mod?.getToken ? fb.mod.getToken(fb.instance) : fb.instance.getToken()
    ).catch(() => null);
    if (!fcmToken) return;

    await dusmintApi.registerPushToken(
      fcmToken,
      Platform.OS === 'ios' ? 'ios' : 'android',
      'dusmint_vendor',
      vendorId || undefined
    );

    const subscribe = (topic: string) =>
      (fb.mod?.subscribeToTopic
        ? fb.mod.subscribeToTopic(fb.instance, topic)
        : fb.instance.subscribeToTopic(topic)
      ).catch(() => {});

    await subscribe('all_users');
    await subscribe('dusmint_partners');
    if (vendorId) {
      await subscribe(`vendor_${vendorId}`);
    }
  } catch (err) {
    console.warn('[VendorPush] Registration failed:', err);
  }
}

export function attachVendorPushListeners(
  onOpenOrders?: () => void,
  vendorId?: string
): () => void {
  const fb = getFirebaseMessagingModule();
  const Notifications = getExpoNotifications();
  const cleanups: Array<() => void> = [];

  if (fb) {
    try {
      const handleMsg = async (remoteMessage: any) => {
        const data = (remoteMessage?.data || {}) as Record<string, string>;
        const title = remoteMessage?.notification?.title || 'New Order Received';
        const body = remoteMessage?.notification?.body || 'Tap to view & pack order.';

        if (data.type === 'dusmint_new_order') {
          try {
            Vibration.vibrate([0, 400, 200, 400]);
          } catch {}
          emitNewOrderPushSignal(data);
        }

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
      };

      const unsubOnMessage = fb.mod?.onMessage
        ? fb.mod.onMessage(fb.instance, handleMsg)
        : fb.instance.onMessage(handleMsg);
      cleanups.push(unsubOnMessage);

      const handleOpened = (remoteMessage: any) => {
        const data = remoteMessage?.data || {};
        if (data.type === 'dusmint_new_order') {
          emitNewOrderPushSignal(data);
          onOpenOrders?.();
        }
      };

      const unsubOpened = fb.mod?.onNotificationOpenedApp
        ? fb.mod.onNotificationOpenedApp(fb.instance, handleOpened)
        : fb.instance.onNotificationOpenedApp(handleOpened);
      cleanups.push(unsubOpened);

      const handleRefresh = async (newToken: string) => {
        try {
          await dusmintApi.registerPushToken(
            newToken,
            Platform.OS === 'ios' ? 'ios' : 'android',
            'dusmint_vendor',
            vendorId
          );
        } catch {}
      };

      const unsubRefresh = fb.mod?.onTokenRefresh
        ? fb.mod.onTokenRefresh(fb.instance, handleRefresh)
        : fb.instance.onTokenRefresh(handleRefresh);
      cleanups.push(unsubRefresh);

      const initialPromise = fb.mod?.getInitialNotification
        ? fb.mod.getInitialNotification(fb.instance)
        : fb.instance.getInitialNotification();

      initialPromise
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
