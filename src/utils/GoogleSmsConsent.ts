import { NativeModules, DeviceEventEmitter, Platform, EmitterSubscription } from 'react-native';

const { GoogleSmsConsent } = NativeModules;

export interface SmsReceivedPayload {
  message: string;
  otp: string;
}

let isNativeArmed = false;
let pendingPayload: SmsReceivedPayload | null = null;
let activeCallback: ((otp: string, fullMessage: string) => void) | null = null;
let sharedSub: EmitterSubscription | null = null;

function ensureSharedListener() {
  if (sharedSub || Platform.OS !== 'android' || !GoogleSmsConsent) return;
  sharedSub = DeviceEventEmitter.addListener(
    'onSmsReceived',
    (data: SmsReceivedPayload) => {
      isNativeArmed = false;
      if (!data?.otp) return;
      if (activeCallback) {
        activeCallback(data.otp, data.message || '');
      } else {
        pendingPayload = data;
      }
    }
  );
}

export const armGoogleSmsConsent = (): void => {
  if (Platform.OS !== 'android' || !GoogleSmsConsent) return;
  pendingPayload = null;
  ensureSharedListener();
  isNativeArmed = true;
  try {
    GoogleSmsConsent.startSmsConsent().catch(() => {
      isNativeArmed = false;
    });
  } catch {
    isNativeArmed = false;
  }
};

export const startGoogleSmsConsent = (
  onOtpReceived: (otp: string, fullMessage: string) => void
): (() => void) => {
  if (Platform.OS !== 'android' || !GoogleSmsConsent) {
    return () => {};
  }

  activeCallback = onOtpReceived;
  ensureSharedListener();

  if (pendingPayload?.otp) {
    const buffered = pendingPayload;
    pendingPayload = null;
    onOtpReceived(buffered.otp, buffered.message || '');
  } else if (!isNativeArmed) {
    armGoogleSmsConsent();
  }

  return () => {
    if (activeCallback === onOtpReceived) {
      activeCallback = null;
    }
    pendingPayload = null;
    isNativeArmed = false;
    try {
      GoogleSmsConsent.stopSmsConsent().catch(() => {});
    } catch {}
  };
};
