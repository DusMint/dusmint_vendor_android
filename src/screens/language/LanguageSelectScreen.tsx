import React, { useState, useRef } from 'react';
import {
  View,
  Text,
  TouchableOpacity,
  ScrollView,
  StatusBar,
  StyleSheet,
  Animated,
  LayoutChangeEvent,
} from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { useVendorAuthStore } from '../../state/useVendorAuthStore';

interface LayoutRect {
  x: number;
  y: number;
  width: number;
  height: number;
}

const LANGUAGES = [
  { id: 'en', name: 'English', localName: 'English' },
  { id: 'hi', name: 'Hindi', localName: 'हिंदी' },
  { id: 'bn', name: 'Bengali', localName: 'বাংলা' },
  { id: 'mr', name: 'Marathi', localName: 'मराठी' },
  { id: 'te', name: 'Telugu', localName: 'తెలుగు' },
  { id: 'ta', name: 'Tamil', localName: 'தமிழ்' },
  { id: 'kn', name: 'Kannada', localName: 'ಕನ್ನಡ' },
  { id: 'gu', name: 'Gujarati', localName: 'ગુજરાતી' },
];

const TRANSLATIONS: Record<string, { title: string; subtitle: string; continue: string }> = {
  en: {
    title: 'Choose Language',
    subtitle: 'Select your preferred language to manage your DusMint Dukaan.',
    continue: 'Continue',
  },
  hi: {
    title: 'भाषा चुनें',
    subtitle: 'अपनी दसमिंट दुकान का प्रबंधन करने के लिए पसंदीदा भाषा चुनें।',
    continue: 'जारी रखें',
  },
  bn: {
    title: 'ভাষা নির্বাচন করুন',
    subtitle: 'আপনার ডাসমিন্ট দোকান পরিচালনা করতে পছন্দের ভাষা নির্বাচন করুন।',
    continue: 'চালিয়ে যান',
  },
  mr: {
    title: 'भाषा निवडा',
    subtitle: 'आपले डसमंट दुकान व्यवस्थापित करण्यासाठी पसंतीची भाषा निवडा.',
    continue: 'पुढे जा',
  },
  te: {
    title: 'భాషను ఎంచుకోండి',
    subtitle: 'మీ డస్మింట్ దుకాణాన్ని నిర్వహించడానికి ప్రాధాన్యత గల భాషను ఎంచుకోండి.',
    continue: 'కొనసాగించండి',
  },
  ta: {
    title: 'மொழியைத் தேர்ந்தெடுக்கவும்',
    subtitle: 'உங்கள் டஸ்மிண்ட் கடையை நிர்வகிக்க உங்கள் விருப்பமான மொழியைத் தேர்ந்தெடுக்கவும்.',
    continue: 'தொடரவும்',
  },
  kn: {
    title: 'ಭಾಷೆಯನ್ನು ಆರಿಸಿ',
    subtitle: 'ನಿಮ್ಮ ಡಸ್ಮಿಂಟ್ ಅಂಗಡಿಯನ್ನು ನಿರ್ವಹಿಸಲು ನಿಮ್ಮ ಆದ್ಯತೆಯ ಭಾಷೆಯನ್ನು ಆಯ್ಕೆಮಾಡಿ.',
    continue: 'ಮುಂದುವರಿಸಿ',
  },
  gu: {
    title: 'ભાષા પસંદ કરો',
    subtitle: 'તમારી ડસમિન્ટ દુકાન ચલાવવા માટે તમારી પસંદગીની ભાષા પસંદ કરો.',
    continue: 'ચાલુ રાખો',
  },
};

export const LanguageSelectScreen: React.FC<{ navigation: any }> = ({ navigation }) => {
  const insets = useSafeAreaInsets();
  const [selectedLang, setSelectedLang] = useState('en');
  const setLanguage = useVendorAuthStore((s) => s.setLanguage);

  // Position and size tracking for the animated gliding selection indicator
  const cardLayouts = useRef<Record<string, LayoutRect>>({});
  const [indicatorReady, setIndicatorReady] = useState(false);
  const [indicatorSize, setIndicatorSize] = useState<{ width: number; height: number } | null>(null);

  const indicatorX = useRef(new Animated.Value(0)).current;
  const indicatorY = useRef(new Animated.Value(0)).current;
  const indicatorOpacity = useRef(new Animated.Value(0)).current;

  const t = TRANSLATIONS[selectedLang] || TRANSLATIONS.en;

  const handleCardLayout = (id: string, e: LayoutChangeEvent) => {
    const { x, y, width, height } = e.nativeEvent.layout;
    cardLayouts.current[id] = { x, y, width, height };

    if (id === selectedLang && !indicatorReady) {
      indicatorX.setValue(x);
      indicatorY.setValue(y);
      setIndicatorSize({ width, height });
      setIndicatorReady(true);
      Animated.timing(indicatorOpacity, {
        toValue: 1,
        duration: 180,
        useNativeDriver: true,
      }).start();
    }
  };

  const handleSelectLang = (id: string) => {
    if (id === selectedLang) return;
    setSelectedLang(id);

    const target = cardLayouts.current[id];
    if (target) {
      Animated.parallel([
        Animated.spring(indicatorX, {
          toValue: target.x,
          damping: 20,
          stiffness: 240,
          mass: 0.7,
          useNativeDriver: true,
        }),
        Animated.spring(indicatorY, {
          toValue: target.y,
          damping: 20,
          stiffness: 240,
          mass: 0.7,
          useNativeDriver: true,
        }),
      ]).start();
    }
  };

  const handleContinue = () => {
    // Only English & Hindi translations are currently wired across the app; other cards fall back cleanly to English
    setLanguage(selectedLang === 'hi' ? 'hi' : 'en');
    navigation.replace('VendorLogin');
  };

  return (
    <SafeAreaView style={styles.container} edges={['top', 'left', 'right']}>
      <StatusBar barStyle="dark-content" backgroundColor="#FFFFFF" />

      <ScrollView
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
      >
        {/* Header Section without illustration */}
        <View style={styles.headerSection}>
          <Text style={styles.title}>{t.title}</Text>
          <Text style={styles.subtitle}>{t.subtitle}</Text>
        </View>

        {/* 2-Column Language Grid */}
        <View style={styles.gridContainer}>
          {/* Animated Gliding Indicator Box */}
          <Animated.View
            pointerEvents="none"
            style={[
              styles.activeIndicator,
              {
                left: 0,
                top: 0,
                width: indicatorSize?.width ?? 0,
                height: indicatorSize?.height ?? 0,
                opacity: indicatorOpacity,
                transform: [{ translateX: indicatorX }, { translateY: indicatorY }],
              },
            ]}
          />

          {LANGUAGES.map((lang) => {
            const isSelected = selectedLang === lang.id;
            return (
              <TouchableOpacity
                key={lang.id}
                activeOpacity={0.75}
                onPress={() => handleSelectLang(lang.id)}
                onLayout={(e) => handleCardLayout(lang.id, e)}
                style={[
                  styles.langCard,
                  isSelected ? styles.langCardSelected : styles.langCardUnselected,
                ]}
              >
                <Text
                  style={[
                    styles.langName,
                    isSelected && styles.langNameSelected,
                  ]}
                >
                  {lang.name}
                </Text>
                {lang.name !== lang.localName && (
                  <Text
                    style={[
                      styles.langLocalName,
                      isSelected && styles.langLocalNameSelected,
                    ]}
                  >
                    {lang.localName}
                  </Text>
                )}
              </TouchableOpacity>
            );
          })}
        </View>
      </ScrollView>

      {/* Pinned Bottom CTA Button */}
      <View
        style={[
          styles.bottomBar,
          { paddingBottom: Math.max(insets.bottom + 12, 24) },
        ]}
      >
        <TouchableOpacity
          activeOpacity={0.85}
          onPress={handleContinue}
          style={styles.continueButton}
        >
          <Text style={styles.continueButtonText}>{t.continue.toUpperCase()}</Text>
        </TouchableOpacity>
      </View>
    </SafeAreaView>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#FFFFFF',
  },
  scrollContent: {
    flexGrow: 1,
    paddingHorizontal: 24,
    paddingTop: 8,
    paddingBottom: 24,
  },
  headerSection: {
    paddingTop: 24,
    marginBottom: 32,
    alignItems: 'center',
  },
  title: {
    fontSize: 24,
    fontFamily: 'PlusJakartaSans-Medium',
    color: '#0F172A',
    marginBottom: 8,
    textAlign: 'center',
    letterSpacing: -0.5,
  },
  subtitle: {
    fontSize: 14,
    color: '#64748B',
    textAlign: 'center',
    paddingHorizontal: 16,
    lineHeight: 20,
    fontFamily: 'PlusJakartaSans-Medium',
  },
  gridContainer: {
    position: 'relative',
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
  },
  activeIndicator: {
    position: 'absolute',
    borderRadius: 18,
    borderWidth: 2,
    borderColor: '#047A36',
    backgroundColor: '#F0FDF4',
    shadowColor: '#047A36',
    shadowOffset: { width: 0, height: 3 },
    shadowOpacity: 0.18,
    shadowRadius: 8,
    elevation: 3,
    zIndex: 1,
  },
  langCard: {
    width: '48%',
    minHeight: 82,
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 14,
    paddingHorizontal: 10,
    borderRadius: 18,
    borderWidth: 2,
    marginBottom: 12,
    zIndex: 2,
  },
  langCardUnselected: {
    borderColor: '#F1F5F9',
    backgroundColor: 'transparent',
  },
  langCardSelected: {
    borderColor: 'transparent',
    backgroundColor: 'transparent',
  },
  langName: {
    fontSize: 16,
    lineHeight: 20,
    includeFontPadding: false,
    textAlignVertical: 'center',
    fontFamily: 'PlusJakartaSans-Medium',
    color: '#334155',
    marginBottom: 3,
  },
  langNameSelected: {
    color: '#047A36',
    fontFamily: 'PlusJakartaSans-Medium',
  },
  langLocalName: {
    fontSize: 13,
    lineHeight: 16,
    includeFontPadding: false,
    textAlignVertical: 'center',
    fontFamily: 'PlusJakartaSans-Medium',
    color: '#94A3B8',
  },
  langLocalNameSelected: {
    color: '#059669',
    fontFamily: 'PlusJakartaSans-Medium',
  },
  bottomBar: {
    paddingHorizontal: 24,
    paddingTop: 12,
    backgroundColor: '#FFFFFF',
    borderTopWidth: 1,
    borderTopColor: '#F8FAFC',
  },
  continueButton: {
    height: 54,
    backgroundColor: '#047A36',
    borderRadius: 16,
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: '#047A36',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.25,
    shadowRadius: 8,
    elevation: 3,
  },
  continueButtonText: {
    color: '#FFFFFF',
    fontFamily: 'PlusJakartaSans-Medium',
    fontSize: 16.5,
    lineHeight: 20,
    includeFontPadding: false,
    textAlignVertical: 'center',
    letterSpacing: 1,
  },
});
