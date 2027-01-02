import React, { useState } from 'react';
import {
  View,
  Text,
  TouchableOpacity,
  StyleSheet,
  ScrollView,
  Image,
  Alert,
  TextInput,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import * as ImagePicker from 'expo-image-picker';
import { dusmintApi } from '../../api-client/client';
import { KeyboardAwareScrollView } from '../../components/KeyboardAwareScrollView';

export const VendorPackScreen: React.FC<{ navigation: any; route: any }> = ({
  navigation,
  route,
}) => {
  const insets = useSafeAreaInsets();
  const { partId, orderCode, items } = route.params || {
    partId: '',
    orderCode: 'DM-ORDER',
    items: [],
  };

  // Exclude items already marked unavailable via Shortage so the vendor isn't blocked from sealing the pack
  const itemList = Array.isArray(items)
    ? items.filter((it: any) => String(it?.status || 'included') !== 'unavailable')
    : [];
  const [checkedIds, setCheckedIds] = useState<Record<string, boolean>>({});
  const [weightGrams, setWeightGrams] = useState<string>('');
  const [photoUri, setPhotoUri] = useState<string | null>(null);
  const [photoBase64, setPhotoBase64] = useState<string | null>(null);
  const [sealCode, setSealCode] = useState<string>('');
  const [submitting, setSubmitting] = useState(false);

  const toggleItemChecked = (itemKey: string) => {
    setCheckedIds((prev) => ({ ...prev, [itemKey]: !prev[itemKey] }));
  };

  const allItemsChecked =
    itemList.length === 0 ||
    itemList.every((it: any, idx: number) => Boolean(checkedIds[String(it.id || idx)]));

  const handleGenerateSeal = () => {
    if (sealCode) {
      setSealCode('');
      return;
    }
    const shortId = String(partId || 'PART').replace(/[^a-zA-Z0-9]/g, '').slice(0, 6).toUpperCase() || 'PACKED';
    const timeSuffix = String(Date.now()).slice(-4);
    setSealCode(`DM-SEAL-${shortId}-${timeSuffix}`);
  };

  const handleCapturePhoto = async () => {
    const launchLibrary = async () => {
      const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
      if (!perm.granted) {
        Alert.alert('Permission Needed', 'Allow gallery access to attach a packed bag photo.');
        return;
      }
      const res = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ['images'],
        quality: 0.65,
        base64: true,
      });
      if (!res.canceled && res.assets?.[0]) {
        const asset = res.assets[0];
        setPhotoUri(asset.uri);
        if (asset.base64) {
          setPhotoBase64(`data:image/jpeg;base64,${asset.base64}`);
        }
      }
    };

    const launchCamera = async () => {
      const perm = await ImagePicker.requestCameraPermissionsAsync();
      if (!perm.granted) {
        Alert.alert('Camera Permission Needed', 'Allow camera access or pick from gallery instead.');
        return;
      }
      const res = await ImagePicker.launchCameraAsync({
        quality: 0.65,
        base64: true,
      });
      if (!res.canceled && res.assets?.[0]) {
        const asset = res.assets[0];
        setPhotoUri(asset.uri);
        if (asset.base64) {
          setPhotoBase64(`data:image/jpeg;base64,${asset.base64}`);
        }
      }
    };

    Alert.alert('Packed Bag Photo', 'Capture the sealed bag before handing over to the rider.', [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Gallery', onPress: launchLibrary },
      { text: 'Camera', onPress: launchCamera },
    ]);
  };

  const handleMarkReady = async () => {
    if (!partId) {
      Alert.alert('Error', 'Missing order reference.');
      return;
    }

    if (!allItemsChecked) {
      Alert.alert(
        'Check All Items',
        'Please confirm every item in the list is packed before marking ready.'
      );
      return;
    }

    if (!sealCode.trim()) {
      Alert.alert(
        'Seal Tag Required',
        'Please enter or generate the tamper-evident seal code.'
      );
      return;
    }

    const parsedWeight = parseInt(weightGrams.replace(/[^\d]/g, ''), 10);
    setSubmitting(true);
    try {
      const res = await dusmintApi.packOrderPart(partId, {
        sealQr: sealCode.trim(),
        ...(Number.isFinite(parsedWeight) && parsedWeight > 0 ? { packedWeightGrams: parsedWeight } : {}),
        ...(photoBase64 ? { photoBase64 } : {}),
      });

      setSubmitting(false);
      const otpNote = res?.pickupOtp
        ? `\n\nShop Pickup OTP: ${res.pickupOtp}\nShare this 4-digit OTP with the Ridus rider on arrival.`
        : '';
      const dispatchNote =
        res?.allPartsReady === false
          ? '\n\nWaiting for other store(s) in this order to finish packing before dispatching a rider.'
          : '\n\nSearching for a nearby Ridus delivery partner now.';

      Alert.alert(
        'Order Ready for Rider Pickup!',
        `Seal #${sealCode.trim()} recorded.${otpNote}${dispatchNote}`,
        [{ text: 'OK', onPress: () => navigation.goBack() }]
      );
    } catch (err: any) {
      setSubmitting(false);
      Alert.alert(
        'Could Not Mark Ready',
        err?.response?.data?.message || err?.message || 'Network or server error. Please check your connection and try again.'
      );
    }
  };

  return (
    <View style={styles.container}>
      <View style={[styles.header, { paddingTop: insets.top > 0 ? insets.top + 8 : 16 }]}>
        <TouchableOpacity
          onPress={() => navigation.goBack()}
          style={styles.backBtn}
          activeOpacity={0.7}
        >
          <Image
            source={require('../../../assets/img/btn_back.png')}
            style={styles.backIcon}
            resizeMode="contain"
          />
        </TouchableOpacity>
        <View>
          <Text style={styles.headerTitle}>Pack & Verify Order</Text>
          <Text style={styles.subText}>{orderCode}</Text>
        </View>
      </View>

      <KeyboardAwareScrollView
        contentContainerStyle={[
          styles.scroll,
          { paddingBottom: (insets.bottom > 0 ? insets.bottom : 16) + 96 },
        ]}
        showsVerticalScrollIndicator={false}
      >
        {/* Step 1: Item Checkoff */}
        <View style={styles.card}>
          <Text style={styles.stepNum}>STEP 1: VERIFY ITEMS ({itemList.length})</Text>
          <Text style={styles.cardHeading}>Tap each item as you pack it</Text>
          {itemList.length === 0 ? (
            <Text style={styles.cardDesc}>No items listed on this part.</Text>
          ) : (
            itemList.map((item: any, idx: number) => {
              const key = String(item.id || idx);
              const isChecked = Boolean(checkedIds[key]);
              return (
                <TouchableOpacity
                  key={key}
                  activeOpacity={0.75}
                  onPress={() => toggleItemChecked(key)}
                  style={[
                    styles.checkItemRow,
                    isChecked && styles.checkItemRowDone,
                  ]}
                >
                  <Ionicons
                    name={isChecked ? 'checkbox' : 'square-outline'}
                    size={22}
                    color={isChecked ? '#047A36' : '#64748B'}
                  />
                  <Text style={styles.checkItemName} numberOfLines={2}>
                    {item.name}
                  </Text>
                  <Text style={styles.checkItemQty}>
                    {item.quantity > 1 ? `${item.quantity} × ${item.unit}` : item.unit}
                  </Text>
                </TouchableOpacity>
              );
            })
          )}
        </View>

        {/* Step 2: Optional Bag Weight */}
        <View style={styles.card}>
          <Text style={styles.stepNum}>STEP 2: BAG WEIGHT (OPTIONAL)</Text>
          <Text style={styles.cardHeading}>Enter Total Weight (grams)</Text>
          <TextInput
            value={weightGrams}
            onChangeText={(t) => setWeightGrams(t.replace(/[^\d]/g, ''))}
            placeholder="e.g. 1250 (optional)"
            placeholderTextColor="#94A3B8"
            keyboardType="number-pad"
            style={styles.textInputBox}
          />
          <View style={styles.weightAdjustRow}>
            {[500, 1000, 2000].map((preset) => (
              <TouchableOpacity
                key={preset}
                onPress={() => setWeightGrams(String(preset))}
                style={styles.weightAdjustBtn}
              >
                <Text style={styles.weightAdjustText}>{preset}g</Text>
              </TouchableOpacity>
            ))}
          </View>
        </View>

        {/* Step 3: Real Bag Photo (Optional but recommended) */}
        <View style={styles.card}>
          <Text style={styles.stepNum}>STEP 3: BAG PHOTO (OPTIONAL)</Text>
          <Text style={styles.cardHeading}>Photo of Sealed Bag</Text>

          <TouchableOpacity
            activeOpacity={0.8}
            onPress={handleCapturePhoto}
            style={[styles.boxCta, photoUri ? styles.boxCtaDone : null]}
          >
            <View style={styles.boxIconCircle}>
              <Ionicons
                name={photoUri ? 'checkmark-circle-outline' : 'camera-outline'}
                size={26}
                color={photoUri ? '#047A36' : '#0F172A'}
              />
            </View>
            <Text style={[styles.ctaLabel, photoUri ? styles.ctaLabelDone : null]}>
              {photoUri ? 'Photo Attached (Tap to Replace)' : 'Take or Choose Bag Photo'}
            </Text>
          </TouchableOpacity>
          {photoUri ? (
            <Image source={{ uri: photoUri }} style={styles.previewImage} resizeMode="cover" />
          ) : null}
        </View>

        {/* Step 4: Seal Tag */}
        <View style={styles.card}>
          <Text style={styles.stepNum}>STEP 4: TAMPER SEAL</Text>
          <Text style={styles.cardHeading}>Security Seal Tag</Text>

          <TextInput
            value={sealCode}
            onChangeText={setSealCode}
            placeholder="Enter printed seal number or generate tag"
            placeholderTextColor="#94A3B8"
            autoCapitalize="characters"
            style={styles.textInputBox}
          />

          <TouchableOpacity
            activeOpacity={0.8}
            onPress={handleGenerateSeal}
            style={[styles.boxCta, sealCode ? styles.boxCtaDone : null]}
          >
            <View style={styles.boxIconCircle}>
              <Ionicons
                name={sealCode ? 'shield-checkmark-outline' : 'qr-code-outline'}
                size={26}
                color={sealCode ? '#047A36' : '#0F172A'}
              />
            </View>
            <Text style={[styles.ctaLabel, sealCode ? styles.ctaLabelDone : null]}>
              {sealCode ? `Seal Tag: #${sealCode}` : 'Generate Tamper Seal Tag'}
            </Text>
          </TouchableOpacity>
        </View>
      </KeyboardAwareScrollView>

      {/* Complete Button with Safe Area Bottom */}
      <View style={[styles.bottomBar, { paddingBottom: insets.bottom > 0 ? insets.bottom + 12 : 20 }]}>
        <TouchableOpacity
          activeOpacity={0.85}
          onPress={handleMarkReady}
          disabled={submitting}
          style={[styles.readyBtn, submitting && { opacity: 0.7 }]}
        >
          <Text style={styles.readyBtnText}>
            {submitting ? 'Marking Ready...' : 'Ready for Rider Pickup →'}
          </Text>
        </TouchableOpacity>
      </View>
    </View>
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
    paddingHorizontal: 16,
    paddingBottom: 14,
    backgroundColor: '#FFFFFF',
    borderBottomWidth: 1,
    borderBottomColor: '#F1F5F9',
    shadowColor: '#0F172A',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.04,
    shadowRadius: 6,
    elevation: 3,
  },
  backBtn: {
    paddingRight: 14,
    paddingVertical: 4,
  },
  backIcon: {
    width: 22,
    height: 22,
  },
  headerTitle: {
    fontFamily: 'PlusJakartaSans-Medium',
    fontSize: 20,
    color: '#0F172A',
  },
  subText: {
    fontSize: 14,
    color: '#334155',
    fontFamily: 'PlusJakartaSans-Medium',
    marginTop: 1,
  },
  scroll: {
    padding: 16,
    paddingBottom: 100,
  },
  card: {
    backgroundColor: '#FFFFFF',
    borderRadius: 18,
    padding: 16,
    marginBottom: 14,
    borderWidth: 1.5,
    borderColor: '#CBD5E1',
    shadowColor: '#0F172A',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.04,
    shadowRadius: 6,
    elevation: 2,
  },
  stepTitleRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 8,
  },
  stepNum: {
    fontSize: 12,
    fontFamily: 'PlusJakartaSans-Medium',
    color: '#475569',
    letterSpacing: 0.5,
  },
  bleStatus: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#ECFDF5',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 6,
  },
  bleDotView: {
    width: 7,
    height: 7,
    borderRadius: 3.5,
    backgroundColor: '#047A36',
    marginRight: 6,
  },
  bleText: {
    fontSize: 12,
    fontFamily: 'PlusJakartaSans-Medium',
    color: '#047A36',
  },
  cardHeading: {
    fontFamily: 'PlusJakartaSans-Medium',
    fontSize: 18,
    color: '#0F172A',
    marginBottom: 4,
  },
  cardDesc: {
    fontSize: 14,
    color: '#334155',
    lineHeight: 20,
    marginBottom: 12,
  },
  scaleDisplay: {
    backgroundColor: '#0F172A',
    borderRadius: 14,
    paddingVertical: 18,
    alignItems: 'center',
    marginVertical: 10,
  },
  scaleValue: {
    fontFamily: 'PlusJakartaSans-Medium',
    fontSize: 44,
    color: '#34D399',
    letterSpacing: 1,
  },
  scaleUnit: {
    fontSize: 11,
    fontFamily: 'PlusJakartaSans-Medium',
    color: '#94A3B8',
    letterSpacing: 1.5,
    marginTop: 2,
  },
  weightAdjustRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginVertical: 8,
    gap: 8,
  },
  textInputBox: {
    backgroundColor: '#F8FAFC',
    borderWidth: 1,
    borderColor: '#CBD5E1',
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 15,
    fontFamily: 'PlusJakartaSans-Medium',
    color: '#0F172A',
    marginTop: 8,
    marginBottom: 8,
  },
  checkItemRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingVertical: 10,
    paddingHorizontal: 10,
    borderRadius: 10,
    backgroundColor: '#F8FAFC',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    marginTop: 8,
  },
  checkItemRowDone: {
    backgroundColor: '#ECFDF5',
    borderColor: '#86EFAC',
  },
  checkItemName: {
    flex: 1,
    fontSize: 14,
    lineHeight: 18,
    includeFontPadding: false,
    textAlignVertical: 'center',
    fontFamily: 'PlusJakartaSans-Medium',
    color: '#0F172A',
  },
  checkItemQty: {
    fontSize: 12.5,
    lineHeight: 16,
    includeFontPadding: false,
    textAlignVertical: 'center',
    fontFamily: 'PlusJakartaSans-SemiBold',
    color: '#334155',
  },
  previewImage: {
    width: '100%',
    height: 150,
    borderRadius: 12,
    marginTop: 10,
  },
  weightAdjustBtn: {
    flex: 1,
    backgroundColor: '#F1F5F9',
    paddingVertical: 8,
    borderRadius: 8,
    alignItems: 'center',
    justifyContent: 'center',
  },
  weightAdjustText: {
    fontSize: 12,
    lineHeight: 15,
    includeFontPadding: false,
    textAlignVertical: 'center',
    fontFamily: 'PlusJakartaSans-Medium',
    color: '#334155',
  },
  weightTolerance: {
    fontSize: 11,
    color: '#64748B',
    textAlign: 'center',
    marginTop: 6,
  },
  boxCta: {
    backgroundColor: '#FFFFFF',
    borderRadius: 14,
    borderWidth: 1.5,
    borderColor: '#E2E8F0',
    paddingVertical: 14,
    paddingHorizontal: 16,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    marginTop: 8,
  },
  boxCtaDone: {
    backgroundColor: '#ECFDF5',
    borderColor: '#86EFAC',
  },
  boxIconCircle: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: '#ECFDF5',
    borderWidth: 1,
    borderColor: '#A7F3D0',
    alignItems: 'center',
    justifyContent: 'center',
  },
  ctaLabel: {
    fontSize: 16,
    lineHeight: 20,
    includeFontPadding: false,
    textAlignVertical: 'center',
    fontFamily: 'PlusJakartaSans-Medium',
    color: '#0F172A',
    flex: 1,
  },
  ctaLabelDone: {
    color: '#047A36',
    fontFamily: 'PlusJakartaSans-Medium',
  },
  bottomBar: {
    position: 'absolute',
    bottom: 0,
    left: 0,
    right: 0,
    backgroundColor: '#FFFFFF',
    borderTopWidth: 1,
    borderTopColor: '#F1F5F9',
    paddingHorizontal: 16,
    paddingTop: 12,
    shadowColor: '#0F172A',
    shadowOffset: { width: 0, height: -3 },
    shadowOpacity: 0.05,
    shadowRadius: 8,
    elevation: 8,
  },
  readyBtn: {
    backgroundColor: '#047A36',
    paddingVertical: 15,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: '#047A36',
    shadowOffset: { width: 0, height: 3 },
    shadowOpacity: 0.25,
    shadowRadius: 6,
    elevation: 3,
  },
  readyBtnText: {
    color: '#FFFFFF',
    fontSize: 16.5,
    lineHeight: 20,
    includeFontPadding: false,
    textAlignVertical: 'center',
    fontFamily: 'PlusJakartaSans-Medium',
    letterSpacing: 0.3,
  },
});
