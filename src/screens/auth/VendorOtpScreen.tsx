import React, { useState, useEffect, useCallback, useRef } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  Platform,
  TouchableWithoutFeedback,
  Keyboard,
  Alert,
  ActivityIndicator,
} from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { StatusBar } from 'expo-status-bar';
import { Ionicons } from '@expo/vector-icons';
import { dusmintApi } from '../../api-client/client';
import { useVendorAuthStore } from '../../state/useVendorAuthStore';
import { OtpInputBoxes } from './widgets/OtpInputBoxes';
import { startGoogleSmsConsent, armGoogleSmsConsent } from '../../utils/GoogleSmsConsent';
import { KeyboardAwareScrollView } from '../../components/KeyboardAwareScrollView';
import { getVendorOtpCooldownRemaining, recordVendorOtpSent } from './VendorLoginScreen';

export const VendorOtpScreen: React.FC<{ route: any; navigation: any }> = ({ route, navigation }) => {
  const insets = useSafeAreaInsets();
  const phone = route.params?.phone || '';
  const fullPhoneKey = phone.startsWith('+91') ? phone : `+91${phone}`;
  const [otp, setOtp] = useState('');
  const [timer, setTimer] = useState(() => getVendorOtpCooldownRemaining(fullPhoneKey) || 45);
  const [smsAttemptKey, setSmsAttemptKey] = useState(0);
  const [loading, setLoading] = useState(false);
  const [resending, setResending] = useState(false);
  const [error, setError] = useState('');

  const setAuth = useVendorAuthStore((s) => s.setAuth);
  const isVerifyingRef = useRef(false);
  const verifiedSuccessRef = useRef(false);
  const handleVerifyRef = useRef<(codeToVerify?: string) => void>(() => {});

  const handleVerify = useCallback(
    async (codeToVerify?: string) => {
      if (isVerifyingRef.current || verifiedSuccessRef.current) return;
      const code = (typeof codeToVerify === 'string' ? codeToVerify : otp).replace(/\D/g, '').slice(0, 6);
      if (code.length < 6) {
        setError('Please enter the complete 6-digit code');
        return;
      }

      Keyboard.dismiss();
      isVerifyingRef.current = true;
      setError('');
      setLoading(true);

      try {
        const fullPhone = phone.startsWith('+91') ? phone : `+91${phone}`;
        const res = await dusmintApi.verifyPhoneOtp(fullPhone, code);
        verifiedSuccessRef.current = true;
        setLoading(false);
        setAuth(res.token, res.user, !res.isNewVendor, res.vendor);

        if (res.isNewVendor) {
          navigation.reset({
            index: 0,
            routes: [{ name: 'VendorOnboarding', params: { phone: fullPhone, authUserId: res.user?.id } }],
          });
        } else {
          navigation.reset({
            index: 0,
            routes: [{ name: 'Tabs' }],
          });
        }
      } catch (err: any) {
        setLoading(false);
        const serverMsg =
          err?.response?.data?.message ||
          'Invalid OTP code. Please check the SMS received on your phone.';
        setError(serverMsg);
      } finally {
        isVerifyingRef.current = false;
      }
    },
    [otp, phone, setAuth, navigation]
  );

  handleVerifyRef.current = handleVerify;

  // 1. Google Play Services SMS Consent (only re-arms on Resend/mount, never on each keystroke)
  useEffect(() => {
    const cleanup = startGoogleSmsConsent((extractedOtp) => {
      const clean = String(extractedOtp || '').replace(/\D/g, '').slice(0, 6);
      if (clean.length === 6 && !verifiedSuccessRef.current) {
        setOtp(clean);
        setError('');
        handleVerifyRef.current(clean);
      }
    });

    return () => cleanup();
  }, [smsAttemptKey]);

  // Timer countdown
  useEffect(() => {
    if (timer <= 0) return;
    const interval = setInterval(() => {
      setTimer((prev) => prev - 1);
    }, 1000);
    return () => clearInterval(interval);
  }, [timer]);

  const handleResend = async () => {
    if (timer > 0 || resending) return;
    setResending(true);
    setError('');

    try {
      const fullPhone = phone.startsWith('+91') ? phone : `+91${phone}`;
      armGoogleSmsConsent();
      await dusmintApi.sendPhoneOtp(fullPhone);
      recordVendorOtpSent(fullPhone);
      setTimer(45);
      setSmsAttemptKey((prev) => prev + 1);
      setResending(false);
      Alert.alert('Code Sent', 'A verification code has been sent via SMS.');
    } catch (err: any) {
      setResending(false);
      const errMsg =
        err?.response?.data?.message || 'Could not resend OTP. Please try again in a moment.';
      setError(errMsg);
      Alert.alert('Resend Failed', errMsg);
    }
  };

  const formattedTimer = timer < 10 ? `00:0${timer}` : `00:${timer}`;

  return (
    <SafeAreaView style={styles.container} edges={['top', 'left', 'right']}>
      <StatusBar style="dark" />

      <TouchableWithoutFeedback onPress={Keyboard.dismiss} accessible={false}>
        <KeyboardAwareScrollView
          containerStyle={styles.keyboardAvoid}
          contentContainerStyle={[
            styles.scrollContent,
            { paddingBottom: Math.max(insets.bottom, 20) + 16 },
          ]}
          extraBottomPadding={20}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
        >
            {/* Top Back Navigation */}
            <TouchableOpacity
              style={styles.backButton}
              activeOpacity={0.7}
              onPress={() => navigation.goBack()}
            >
              <Ionicons name="arrow-back" size={22} color="#0F172A" />
            </TouchableOpacity>

            <Text style={styles.title}>Verify Mobile</Text>
            <View style={styles.subtitleRow}>
              <Text style={styles.subtitle}>
                Code sent to <Text style={styles.phoneHighlight}>{phone}</Text>
              </Text>
              <TouchableOpacity
                onPress={() => navigation.goBack()}
                activeOpacity={0.7}
                hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
              >
                <Text style={styles.editText}>Edit</Text>
              </TouchableOpacity>
            </View>

            {/* 6-digit Input Boxes */}
            <View style={styles.otpBoxWrapper}>
              <OtpInputBoxes
                length={6}
                value={otp}
                onChange={(val) => {
                  setOtp(val);
                  if (error) setError('');
                }}
                hasError={Boolean(error)}
                onComplete={handleVerify}
                autoFocus={false}
              />
            </View>

            {/* Inline Error Message */}
            {Boolean(error) && (
              <View style={styles.errorBox}>
                <Ionicons name="alert-circle" size={16} color="#EF4444" style={{ marginRight: 6 }} />
                <Text style={styles.errorText}>{error}</Text>
              </View>
            )}

            {/* Submit Verification Button */}
            <TouchableOpacity
              style={[styles.verifyButton, otp.length < 6 && styles.verifyButtonDisabled]}
              activeOpacity={0.85}
              disabled={loading || otp.length < 6}
              onPress={() => handleVerify()}
            >
              {loading ? (
                <ActivityIndicator size="small" color="#FFFFFF" />
              ) : (
                <Text style={styles.verifyButtonText}>Continue</Text>
              )}
            </TouchableOpacity>

            {/* Resend Timer & Button */}
            <View style={styles.resendRow}>
              <Text style={styles.resendQuestion}>Didn't get the code?</Text>
              {timer > 0 ? (
                <Text style={styles.resendTimerText}>
                  Resend code in <Text style={styles.timerBold}>{formattedTimer}</Text>
                </Text>
              ) : (
                <TouchableOpacity
                  onPress={handleResend}
                  activeOpacity={0.7}
                  disabled={resending}
                >
                  <Text style={styles.resendActionText}>
                    {resending ? 'Sending...' : 'Resend OTP'}
                  </Text>
                </TouchableOpacity>
              )}
            </View>
        </KeyboardAwareScrollView>
      </TouchableWithoutFeedback>
    </SafeAreaView>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#FFFFFF',
  },
  keyboardAvoid: {
    flex: 1,
  },
  scrollContent: {
    paddingHorizontal: 24,
    paddingTop: 12,
    paddingBottom: 32,
  },
  backButton: {
    width: 44,
    height: 44,
    borderRadius: 14,
    backgroundColor: '#F8FAFC',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: 28,
  },
  title: {
    fontSize: 24,
    fontFamily: 'PlusJakartaSans-Medium',
    color: '#0F172A',
    letterSpacing: -0.5,
  },
  subtitle: {
    fontSize: 15,
    color: '#334155',
    fontFamily: 'PlusJakartaSans-Medium',
  },
  subtitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginTop: 6,
    marginBottom: 24,
    gap: 8,
  },
  phoneHighlight: {
    fontSize: 16,
    color: '#0F172A',
    fontFamily: 'PlusJakartaSans-Medium',
  },
  editText: {
    fontSize: 14,
    fontFamily: 'PlusJakartaSans-Medium',
    color: '#047A36',
  },
  otpBoxWrapper: {
    marginBottom: 12,
  },
  errorBox: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#FEF2F2',
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: '#FECACA',
    marginBottom: 16,
  },
  errorText: {
    fontSize: 12,
    lineHeight: 16,
    includeFontPadding: false,
    textAlignVertical: 'center',
    fontFamily: 'PlusJakartaSans-Medium',
    color: '#EF4444',
    flex: 1,
  },
  resendRow: {
    alignItems: 'center',
    marginTop: 18,
    marginBottom: 8,
  },
  resendQuestion: {
    fontSize: 12,
    color: '#64748B',
    fontFamily: 'PlusJakartaSans-Regular',
    marginBottom: 4,
  },
  resendTimerText: {
    fontSize: 13,
    color: '#64748B',
    fontFamily: 'PlusJakartaSans-Regular',
  },
  timerBold: {
    fontFamily: 'PlusJakartaSans-Bold',
    color: '#0F172A',
  },
  resendActionText: {
    fontSize: 14,
    fontFamily: 'PlusJakartaSans-Bold',
    color: '#047A36',
  },
  verifyButton: {
    height: 56,
    borderRadius: 16,
    backgroundColor: '#047A36',
    justifyContent: 'center',
    alignItems: 'center',
    marginTop: 12,
  },
  verifyButtonDisabled: {
    backgroundColor: 'rgba(4, 122, 54, 0.4)',
  },
  verifyButtonText: {
    color: '#FFFFFF',
    fontSize: 16,
    lineHeight: 20,
    includeFontPadding: false,
    textAlignVertical: 'center',
    fontFamily: 'PlusJakartaSans-Bold',
    letterSpacing: 0.4,
  },
});
