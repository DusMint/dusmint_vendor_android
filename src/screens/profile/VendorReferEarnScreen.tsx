import React, { useEffect, useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  Image,
  Share,
  Alert,
  StatusBar,
  ActivityIndicator,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { useVendorAuthStore } from '../../state/useVendorAuthStore';
import { dusmintApi } from '../../api-client/client';

const TWO_HOURS_MS = 2 * 60 * 60 * 1000;

interface Props {
  navigation: any;
}

export const VendorReferEarnScreen: React.FC<Props> = ({ navigation }) => {
  const user = useVendorAuthStore((s) => s.user);
  const activeVendor = useVendorAuthStore((s) => s.activeVendor);
  const setActiveVendor = useVendorAuthStore((s) => s.setActiveVendor);

  const [loading, setLoading] = useState(!activeVendor?.id);
  const [copied, setCopied] = useState(false);
  const [qrLoadFailed, setQrLoadFailed] = useState(false);
  const [timeLeft, setTimeLeft] = useState<{ hours: number; minutes: number; isFresh: boolean }>({
    hours: 0,
    minutes: 0,
    isFresh: true,
  });

  useEffect(() => {
    let mounted = true;
    const ensureVendor = async () => {
      try {
        const phone = user?.phone || activeVendor?.owner_phone || '';
        const cleanPhone = phone.replace(/\D/g, '').slice(-10);
        if (!activeVendor?.created_at && cleanPhone) {
          const fresh = await dusmintApi.getMyVendorProfile(cleanPhone);
          if (fresh && mounted) {
            setActiveVendor({ ...activeVendor, ...fresh });
          }
        }
      } catch {
        // Non-blocking
      } finally {
        if (mounted) setLoading(false);
      }
    };
    ensureVendor();
    return () => {
      mounted = false;
    };
  }, [user?.phone, activeVendor?.id, activeVendor?.created_at, activeVendor?.owner_phone, setActiveVendor]);

  useEffect(() => {
    const computeWindow = () => {
      const createdRaw = activeVendor?.created_at || (user as any)?.created_at;
      if (!createdRaw) {
        setTimeLeft({ hours: 2, minutes: 0, isFresh: true });
        return;
      }
      const createdTime = new Date(createdRaw).getTime();
      if (!Number.isFinite(createdTime)) {
        setTimeLeft({ hours: 2, minutes: 0, isFresh: true });
        return;
      }
      const elapsed = Date.now() - createdTime;
      if (elapsed < TWO_HOURS_MS) {
        const remaining = TWO_HOURS_MS - elapsed;
        setTimeLeft({
          hours: Math.floor(remaining / (1000 * 60 * 60)),
          minutes: Math.floor((remaining % (1000 * 60 * 60)) / (1000 * 60)),
          isFresh: true,
        });
      } else {
        setTimeLeft({ hours: 0, minutes: 0, isFresh: false });
      }
    };

    computeWindow();
    const interval = setInterval(computeWindow, 30000);
    return () => clearInterval(interval);
  }, [activeVendor?.created_at, user]);

  const vendorId = activeVendor?.id || '';
  const shopName = activeVendor?.name || 'DusMint Shop Partner';
  const shopPhone = activeVendor?.owner_phone || user?.phone || '';

  const isFreshWindow = timeLeft.isFresh;
  const qrPayload = isFreshWindow
    ? `dusmint-shop:${vendorId}`
    : `dusmint-shop:test:${vendorId}`;
  const qrImageUrl = `https://api.qrserver.com/v1/create-qr-code/?size=500x500&margin=15&data=${encodeURIComponent(
    qrPayload
  )}`;

  const handleCopyId = async () => {
    try {
      // RN legacy Clipboard if available in JS bridge, plus native Share fallback
      // eslint-disable-next-line @typescript-eslint/no-var-requires
      const { Clipboard } = require('react-native');
      if (Clipboard?.setString) {
        Clipboard.setString(qrPayload);
        setCopied(true);
        setTimeout(() => setCopied(false), 3000);
        return;
      }
    } catch {}
    try {
      await Share.share({ message: qrPayload, title: 'DusMint Shop QR ID' });
      setCopied(true);
      setTimeout(() => setCopied(false), 3000);
    } catch {
      Alert.alert('Shop QR ID', qrPayload);
    }
  };

  const handleShareApp = async () => {
    try {
      await Share.share({
        message:
          'Join DusMint Partner & grow your shop sales locally! Download the app on Google Play: https://play.google.com/store/apps/details?id=com.dusmint.vendor&pcampaignid=web_share',
        title: 'Join DusMint Partner',
      });
    } catch {}
  };

  return (
    <SafeAreaView style={styles.container}>
      <StatusBar barStyle="dark-content" />

      {/* Header */}
      <View style={styles.header}>
        <TouchableOpacity
          onPress={() => navigation.goBack()}
          style={styles.backBtn}
          activeOpacity={0.7}
        >
          <Ionicons name="arrow-back" size={24} color="#0F172A" />
        </TouchableOpacity>
        <Text style={styles.headerTitle}>Refer &amp; Earn</Text>
      </View>

      {loading ? (
        <View style={styles.loadingWrap}>
          <ActivityIndicator size="large" color="#047A36" />
        </View>
      ) : !vendorId ? (
        <View style={styles.loadingWrap}>
          <Ionicons name="alert-circle-outline" size={40} color="#64748B" />
          <Text style={{ marginTop: 12, fontSize: 14, color: '#475569', textAlign: 'center', paddingHorizontal: 24 }}>
            Shop profile not loaded yet. Please complete shop onboarding or pull to refresh.
          </Text>
        </View>
      ) : (
        <ScrollView
          contentContainerStyle={styles.scrollContent}
          showsVerticalScrollIndicator={false}
        >
          {/* Top Info Card */}
          <View style={styles.bannerCard}>
            <View style={styles.bannerIconBox}>
              <Ionicons name="qr-code-outline" size={20} color="#047A36" />
            </View>
            <View style={{ flex: 1 }}>
              <View style={styles.bannerTopRow}>
                <Text style={styles.bannerTitle}>
                  {isFreshWindow ? 'ONBOARDING QR ACTIVE' : 'SHOP PARTNER QR'}
                </Text>
                {isFreshWindow && (
                  <Text style={styles.countdownText}>
                    {timeLeft.hours}h {timeLeft.minutes}m left
                  </Text>
                )}
              </View>
              <Text style={styles.bannerSub}>
                Scan this QR code to verify shop onboarding and claim promoter referral rewards.
              </Text>
            </View>
          </View>

          {/* QR Presentation Card */}
          <View style={styles.qrCard}>
            <View style={styles.qrWhiteBox}>
              {vendorId && !qrLoadFailed ? (
                <Image
                  source={{ uri: qrImageUrl }}
                  style={{ width: 230, height: 230 }}
                  resizeMode="contain"
                  onError={() => setQrLoadFailed(true)}
                />
              ) : (
                <View style={styles.qrPlaceholder}>
                  <Ionicons name="qr-code-outline" size={38} color="#64748B" style={{ marginBottom: 8 }} />
                  <Text style={styles.qrPlaceholderText}>
                    {vendorId
                      ? `QR unavailable offline.\nShare ID: ${qrPayload}`
                      : 'Register shop to view QR code'}
                  </Text>
                </View>
              )}
            </View>

            <View style={styles.metaWrap}>
              <Text style={styles.shopName}>{shopName}</Text>
              {shopPhone ? <Text style={styles.shopPhone}>{shopPhone}</Text> : null}

              <View style={styles.verifiedBadge}>
                <Ionicons name="checkmark-circle" size={14} color="#047A36" />
                <Text style={styles.verifiedText}>Verified Shop Partner</Text>
              </View>
            </View>

            {vendorId ? (
              <TouchableOpacity
                onPress={handleCopyId}
                activeOpacity={0.75}
                style={styles.copyChip}
              >
                <Text style={styles.copyChipText}>
                  ID: {vendorId.slice(0, 16)}...
                </Text>
                <Ionicons
                  name={copied ? 'checkmark' : 'copy-outline'}
                  size={14}
                  color="#047A36"
                />
              </TouchableOpacity>
            ) : null}
          </View>

          {/* Share Button */}
          <TouchableOpacity
            onPress={handleShareApp}
            activeOpacity={0.85}
            style={styles.shareBtn}
          >
            <Ionicons name="share-social-outline" size={19} color="#FFFFFF" />
            <Text style={styles.shareBtnText}>Share App with Other Shops</Text>
          </TouchableOpacity>
        </ScrollView>
      )}
    </SafeAreaView>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#F8FAFC',
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 18,
    paddingVertical: 14,
  },
  backBtn: {
    padding: 4,
    marginRight: 10,
  },
  headerTitle: {
    fontFamily: 'PlusJakartaSans-Bold',
    fontSize: 20,
    color: '#0F172A',
  },
  loadingWrap: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  scrollContent: {
    paddingHorizontal: 18,
    paddingBottom: 48,
  },
  bannerCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    borderWidth: 1,
    borderColor: '#BBF7D0',
    padding: 15,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    marginBottom: 18,
  },
  bannerIconBox: {
    width: 40,
    height: 40,
    borderRadius: 12,
    backgroundColor: '#ECFDF5',
    alignItems: 'center',
    justifyContent: 'center',
  },
  bannerTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  bannerTitle: {
    fontFamily: 'PlusJakartaSans-Bold',
    fontSize: 13,
    color: '#0F172A',
    letterSpacing: 0.4,
  },
  countdownText: {
    fontFamily: 'PlusJakartaSans-Bold',
    fontSize: 12,
    color: '#047A36',
  },
  bannerSub: {
    fontFamily: 'PlusJakartaSans-Medium',
    fontSize: 12,
    color: '#64748B',
    marginTop: 3,
    lineHeight: 17,
  },
  qrCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 24,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    padding: 22,
    alignItems: 'center',
    marginBottom: 20,
  },
  qrWhiteBox: {
    backgroundColor: '#FFFFFF',
    padding: 14,
    borderRadius: 18,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    alignItems: 'center',
    justifyContent: 'center',
  },
  qrPlaceholder: {
    width: 230,
    height: 230,
    alignItems: 'center',
    justifyContent: 'center',
  },
  qrPlaceholderText: {
    fontFamily: 'PlusJakartaSans-Medium',
    fontSize: 13,
    color: '#94A3B8',
  },
  metaWrap: {
    marginTop: 18,
    alignItems: 'center',
  },
  shopName: {
    fontFamily: 'PlusJakartaSans-Bold',
    fontSize: 17,
    color: '#0F172A',
  },
  shopPhone: {
    fontFamily: 'PlusJakartaSans-Medium',
    fontSize: 13,
    color: '#64748B',
    marginTop: 3,
  },
  verifiedBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 5,
    backgroundColor: '#ECFDF5',
    borderWidth: 1,
    borderColor: '#BBF7D0',
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 999,
    marginTop: 10,
    flexShrink: 0,
  },
  verifiedText: {
    fontFamily: 'PlusJakartaSans-SemiBold',
    fontSize: 11.5,
    lineHeight: 14,
    includeFontPadding: false,
    textAlignVertical: 'center',
    color: '#047A36',
  },
  copyChip: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 12,
    backgroundColor: '#F8FAFC',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    marginTop: 14,
  },
  copyChipText: {
    fontFamily: 'PlusJakartaSans-Medium',
    fontSize: 12,
    lineHeight: 15,
    includeFontPadding: false,
    textAlignVertical: 'center',
    color: '#475569',
  },
  shareBtn: {
    width: '100%',
    backgroundColor: '#047A36',
    paddingVertical: 15,
    paddingHorizontal: 20,
    borderRadius: 16,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  shareBtnText: {
    fontFamily: 'PlusJakartaSans-Bold',
    fontSize: 15,
    lineHeight: 19,
    includeFontPadding: false,
    textAlignVertical: 'center',
    color: '#FFFFFF',
  },
});
