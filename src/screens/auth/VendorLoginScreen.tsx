import React, { useState, useEffect, useRef, useCallback } from 'react';
import {
  View,
  Text,
  StyleSheet,
  Image,
  Dimensions,
  TextInput,
  TouchableOpacity,
  ActivityIndicator,
  TouchableWithoutFeedback,
  Keyboard,
  Animated,
  useWindowDimensions,
  LayoutChangeEvent,
  Platform,
  Modal,
  Linking,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { StatusBar } from 'expo-status-bar';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { dusmintApi } from '../../api-client/client';
import { armGoogleSmsConsent } from '../../utils/GoogleSmsConsent';
import { IndiaFlag } from './widgets/IndiaFlag';

const VENDOR_OTP_COOLDOWN_MS = 45_000;
const vendorOtpCooldownByPhone = new Map<string, number>();

export const getVendorOtpCooldownRemaining = (fullPhone: string): number => {
  const expiresAt = vendorOtpCooldownByPhone.get(fullPhone) ?? 0;
  return Math.max(0, Math.ceil((expiresAt - Date.now()) / 1000));
};

export const recordVendorOtpSent = (fullPhone: string): void => {
  vendorOtpCooldownByPhone.set(fullPhone, Date.now() + VENDOR_OTP_COOLDOWN_MS);
};

export const VendorLoginScreen: React.FC<{ navigation: any }> = ({ navigation }) => {
  const insets = useSafeAreaInsets();
  const { width: windowWidth, height: windowHeight } = useWindowDimensions();
  const [containerHeight, setContainerHeight] = useState(windowHeight);
  const [isKeyboardVisible, setIsKeyboardVisible] = useState(false);
  const [keyboardHeight, setKeyboardHeight] = useState(0);
  const idleContainerHeightRef = useRef(windowHeight);
  const keyboardOffsetAnim = useRef(new Animated.Value(0)).current;
  const [phone, setPhone] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [isFocused, setIsFocused] = useState(false);
  const [isBlockedModalOpen, setIsBlockedModalOpen] = useState(false);

  const [lockedBgSize, setLockedBgSize] = useState(() => {
    const screen = Dimensions.get('screen');
    return {
      width: Math.max(windowWidth, screen.width),
      height: Math.max(windowHeight, screen.height),
    };
  });

  useEffect(() => {
    if (!isKeyboardVisible) {
      const screen = Dimensions.get('screen');
      setLockedBgSize({
        width: Math.max(windowWidth, screen.width),
        height: Math.max(windowHeight, screen.height),
      });
      if (containerHeight > 0) {
        idleContainerHeightRef.current = containerHeight;
      }
    }
  }, [windowWidth, windowHeight, containerHeight, isKeyboardVisible]);

  const onLayout = useCallback((e: LayoutChangeEvent) => {
    setContainerHeight(e.nativeEvent.layout.height);
  }, []);

  useEffect(() => {
    const showEvent = Platform.OS === 'ios' ? 'keyboardWillShow' : 'keyboardDidShow';
    const hideEvent = Platform.OS === 'ios' ? 'keyboardWillHide' : 'keyboardDidHide';

    const showSub = Keyboard.addListener(showEvent, (e) => {
      setIsKeyboardVisible(true);
      setKeyboardHeight(e.endCoordinates.height);
    });

    const hideSub = Keyboard.addListener(hideEvent, () => {
      setIsKeyboardVisible(false);
      setKeyboardHeight(0);
    });

    return () => {
      showSub.remove();
      hideSub.remove();
    };
  }, []);

  useEffect(() => {
    const osShrunkHeight = Math.max(0, idleContainerHeightRef.current - containerHeight);
    const neededShift = isKeyboardVisible
      ? Math.max(0, keyboardHeight - osShrunkHeight) +
        (Platform.OS === 'android' && osShrunkHeight < 40 ? 6 : 0)
      : 0;

    Animated.timing(keyboardOffsetAnim, {
      toValue: neededShift,
      duration: isKeyboardVisible ? 200 : 160,
      useNativeDriver: true,
    }).start();
  }, [containerHeight, isKeyboardVisible, keyboardHeight, keyboardOffsetAnim]);

  const submitPhone = async (phoneDigits: string) => {
    if (phoneDigits.length < 10 || loading) return;

    const formattedPhone = `+91${phoneDigits}`;

    // Prevent back-and-continue SMS spam: if this number already has an active 45s cooldown,
    // navigate straight back to the OTP screen with the remaining countdown.
    if (getVendorOtpCooldownRemaining(formattedPhone) > 0) {
      Keyboard.dismiss();
      setError('');
      navigation.navigate('VendorOtp', { phone: formattedPhone });
      return;
    }

    Keyboard.dismiss();
    setError('');
    setLoading(true);

    armGoogleSmsConsent();

    try {
      await dusmintApi.sendPhoneOtp(formattedPhone);
      recordVendorOtpSent(formattedPhone);
      setLoading(false);
      navigation.navigate('VendorOtp', { phone: formattedPhone });
    } catch (err: any) {
      setLoading(false);
      if (err?.response?.status === 403 || err?.response?.data?.blocked) {
        setIsBlockedModalOpen(true);
        return;
      }
      setError(
        err?.response?.data?.message ||
          'Could not send verification code. Please check your internet connection and try again.'
      );
    }
  };

  const handlePhoneChange = (text: string) => {
    const digitsOnly = text.replace(/[^0-9]/g, '').slice(0, 10);
    setPhone(digitsOnly);
    if (error) setError('');
  };

  const handleContinue = () => {
    if (phone.length < 10) {
      setError('Please enter a valid 10-digit mobile number');
      return;
    }
    submitPhone(phone);
  };

  const isCompactWidth = windowWidth <= 340;
  const isTenDigitsReady = phone.replace(/[^0-9]/g, '').length === 10;
  const bottomMargin = isKeyboardVisible ? 12 : Math.max(insets.bottom, 12);

  return (
    <View style={styles.keyboardAvoidRoot} onLayout={onLayout}>
      <TouchableWithoutFeedback onPress={Keyboard.dismiss} accessible={false}>
        <View style={styles.screenContainer}>
          <StatusBar style="dark" />

          {/* 1. Full-bleed locked background image */}
          <Image
            source={require('../../../assets/images/login_bg.jpg')}
            style={[
              styles.bgImage,
              { width: lockedBgSize.width, height: lockedBgSize.height },
            ]}
            resizeMode="cover"
          />

          {/* 2. Top Flexible Spacer */}
          <View style={styles.topSpacer} />

          {/* 3. Floating Rounded Login Card synced with DusMint Customer App */}
          <Animated.View
            style={[
              styles.sheetCard,
              {
                marginBottom: bottomMargin,
                paddingHorizontal: isCompactWidth ? 16 : 20,
                transform: [{ translateY: Animated.multiply(keyboardOffsetAnim, -1) }],
              },
              isKeyboardVisible && styles.sheetCardKeyboard,
            ]}
          >
            {/* 1. DusMint Wordmark + Change Language Quick Link */}
            <View style={styles.wordLogoRow}>
              <Image
                source={require('../../../assets/images/dusmint_wordmark.png')}
                style={[styles.wordmarkImage, { marginLeft: -10 }]}
                resizeMode="contain"
              />
              <TouchableOpacity
                onPress={() => navigation.navigate('LanguageSelect')}
                activeOpacity={0.7}
                hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
              >
                <Text style={styles.changeLangLink}>Change Language</Text>
              </TouchableOpacity>
            </View>

            {/* 2. Card heading */}
            <Text style={styles.sheetSubtitle} numberOfLines={1} adjustsFontSizeToFit>
              Enter your mobile number to get started
            </Text>

            <Text style={[styles.inputCaption, isKeyboardVisible && styles.inputCaptionKeyboard]}>
              PHONE NUMBER
            </Text>

            {/* Phone Input with +91 and India Flag */}
            <View
              style={[
                styles.inputBox,
                isFocused && styles.inputBoxFocused,
                Boolean(error) && styles.inputBoxError,
              ]}
            >
              <View style={styles.countryPrefix}>
                <IndiaFlag width={24} height={17} />
                <Text style={styles.countryCode}>+91</Text>
              </View>

              <View style={styles.verticalDivider} />

              <TextInput
                style={styles.phoneInput}
                value={phone}
                onChangeText={handlePhoneChange}
                placeholder="Enter mobile number"
                placeholderTextColor="#5B6F6B"
                keyboardType="number-pad"
                maxLength={10}
                selectionColor="#047A36"
                returnKeyType="done"
                autoFocus={false}
                autoCorrect={false}
                textContentType="telephoneNumber"
                autoComplete="tel-national"
                onFocus={() => setIsFocused(true)}
                onBlur={() => setIsFocused(false)}
                onSubmitEditing={handleContinue}
              />
            </View>

            {Boolean(error) && (
              <View style={styles.errorBox}>
                <Text style={styles.errorText}>{error}</Text>
              </View>
            )}

            {/* Continue Button */}
            <View style={[styles.buttonContainer, isKeyboardVisible && styles.buttonContainerKeyboard]}>
              <TouchableOpacity
                style={[
                  styles.continueBtn,
                  (!isTenDigitsReady || loading) && styles.continueBtnDisabled,
                ]}
                activeOpacity={0.85}
                disabled={loading || !isTenDigitsReady}
                onPress={handleContinue}
              >
                {loading ? (
                  <ActivityIndicator size="small" color="#FFFFFF" />
                ) : (
                  <Text style={styles.continueBtnText}>Continue</Text>
                )}
              </TouchableOpacity>
            </View>

            <Text style={[styles.termsNote, isKeyboardVisible && styles.termsNoteKeyboard]}>
              By continuing, you agree to our{' '}
              <Text
                style={styles.termsLink}
                onPress={() => Linking.openURL('https://riksho.com/terms').catch(() => {})}
              >
                Terms of Service
              </Text>{' '}
              &{' '}
              <Text
                style={styles.termsLink}
                onPress={() => Linking.openURL('https://riksho.com/privacy').catch(() => {})}
              >
                Privacy Policy
              </Text>
            </Text>
          </Animated.View>
        </View>
      </TouchableWithoutFeedback>

      {/* Blocked Partner Number Dialog */}
      <Modal
        visible={isBlockedModalOpen}
        transparent
        animationType="fade"
        statusBarTranslucent
        onRequestClose={() => setIsBlockedModalOpen(false)}
      >
        <View style={styles.blockedBackdrop}>
          <View style={styles.blockedCard}>
            <View style={styles.blockedIconCircle}>
              <Ionicons name="ban-outline" size={28} color="#DC2626" />
            </View>
            <Text style={styles.blockedTitle}>Number Blocked</Text>
            <Text style={styles.blockedMessage}>
              Your number has been blocked from creating or accessing a DusMint Partner store. Please contact support if you believe this is a mistake.
            </Text>
            <TouchableOpacity
              style={styles.blockedBtn}
              onPress={() => setIsBlockedModalOpen(false)}
              activeOpacity={0.85}
            >
              <Text style={styles.blockedBtnText}>Okay</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>
    </View>
  );
};

const styles = StyleSheet.create({
  keyboardAvoidRoot: {
    flex: 1,
    backgroundColor: '#F6EFDD',
  },
  screenContainer: {
    flex: 1,
    position: 'relative',
  },
  bgImage: {
    position: 'absolute',
    top: 0,
    left: 0,
  },
  topSpacer: {
    flex: 1,
  },
  sheetCard: {
    marginHorizontal: 12,
    backgroundColor: '#FFFFFF',
    borderRadius: 28,
    paddingTop: 20,
    paddingBottom: 20,
    ...Platform.select({
      ios: {
        shadowColor: '#000000',
        shadowOffset: { width: 0, height: -8 },
        shadowOpacity: 0.25,
        shadowRadius: 30,
      },
      android: {
        elevation: 16,
      },
    }),
  },
  sheetCardKeyboard: {
    paddingTop: 18,
    paddingBottom: 14,
  },
  wordLogoRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 6,
  },
  changeLangLink: {
    fontSize: 12,
    fontFamily: 'PlusJakartaSans-SemiBold',
    color: '#047A36',
    textDecorationLine: 'underline',
  },
  wordmarkImage: {
    width: 124,
    height: 36,
  },
  sheetSubtitle: {
    fontSize: 15,
    fontFamily: 'PlusJakartaSans-Regular',
    color: '#10302B',
    lineHeight: 20,
  },
  inputCaption: {
    fontSize: 11,
    fontFamily: 'PlusJakartaSans-Bold',
    letterSpacing: 0.88,
    color: '#3B514C',
    marginTop: 14,
    marginBottom: 8,
    textTransform: 'uppercase',
  },
  inputCaptionKeyboard: {
    marginTop: 10,
    marginBottom: 6,
  },
  inputBox: {
    height: 54,
    borderRadius: 16,
    borderWidth: 1.5,
    borderColor: '#CFE0DA',
    backgroundColor: '#FFFFFF',
    paddingHorizontal: 14,
    flexDirection: 'row',
    alignItems: 'center',
  },
  inputBoxFocused: {
    borderColor: '#047A36',
    backgroundColor: '#FFFFFF',
  },
  inputBoxError: {
    borderColor: '#C62828',
    backgroundColor: '#FFFFFF',
  },
  countryPrefix: {
    flexDirection: 'row',
    alignItems: 'center',
    minHeight: 44,
  },
  countryCode: {
    fontSize: 16,
    lineHeight: 20,
    fontFamily: 'PlusJakartaSans-Bold',
    color: '#10302B',
    marginLeft: 8,
    includeFontPadding: false,
    textAlignVertical: 'center',
  },
  verticalDivider: {
    width: 1,
    height: 24,
    backgroundColor: '#DCE8E4',
    marginHorizontal: 12,
  },
  phoneInput: {
    flex: 1,
    height: '100%',
    fontSize: 16,
    fontFamily: 'PlusJakartaSans-Medium',
    color: '#10302B',
    padding: 0,
    includeFontPadding: false,
  },
  errorBox: {
    marginTop: 6,
    paddingHorizontal: 4,
  },
  errorText: {
    fontSize: 12,
    fontFamily: 'PlusJakartaSans-Medium',
    color: '#C62828',
  },
  buttonContainer: {
    marginTop: 14,
  },
  buttonContainerKeyboard: {
    marginTop: 12,
  },
  continueBtn: {
    height: 56,
    borderRadius: 16,
    backgroundColor: '#047A36',
    justifyContent: 'center',
    alignItems: 'center',
  },
  continueBtnDisabled: {
    backgroundColor: '#A8DFC2',
  },
  continueBtnText: {
    color: '#FFFFFF',
    fontSize: 16,
    lineHeight: 20,
    fontFamily: 'PlusJakartaSans-Bold',
    letterSpacing: 0.4,
    includeFontPadding: false,
    textAlignVertical: 'center',
  },
  termsNote: {
    fontSize: 11,
    fontFamily: 'PlusJakartaSans-Regular',
    color: '#5B6F6B',
    textAlign: 'center',
    marginTop: 14,
    lineHeight: 16,
  },
  termsNoteKeyboard: {
    marginTop: 10,
  },
  termsLink: {
    color: '#10302B',
    fontFamily: 'PlusJakartaSans-Bold',
  },
  blockedBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(15, 23, 42, 0.5)',
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: 28,
  },
  blockedCard: {
    width: '100%',
    backgroundColor: '#FFFFFF',
    borderRadius: 22,
    padding: 24,
    alignItems: 'center',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 10 },
    shadowOpacity: 0.16,
    shadowRadius: 20,
    elevation: 14,
  },
  blockedIconCircle: {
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
  blockedTitle: {
    fontFamily: 'PlusJakartaSans-SemiBold',
    fontSize: 19,
    color: '#0F172A',
    marginBottom: 8,
  },
  blockedMessage: {
    fontFamily: 'PlusJakartaSans-Regular',
    fontSize: 13.5,
    color: '#475569',
    textAlign: 'center',
    lineHeight: 20,
    marginBottom: 20,
  },
  blockedBtn: {
    width: '100%',
    height: 46,
    borderRadius: 12,
    backgroundColor: '#047A36',
    alignItems: 'center',
    justifyContent: 'center',
  },
  blockedBtnText: {
    fontFamily: 'PlusJakartaSans-SemiBold',
    fontSize: 15,
    lineHeight: 19,
    includeFontPadding: false,
    textAlignVertical: 'center',
    color: '#FFFFFF',
  },
});
