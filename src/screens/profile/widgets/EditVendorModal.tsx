import React, { useState, useEffect, useRef } from 'react';
import {
  View,
  Text,
  StyleSheet,
  Modal,
  TextInput,
  TouchableOpacity,
  TouchableWithoutFeedback,
  ScrollView,
  Alert,
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
  Animated,
  Image,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import * as ImagePicker from 'expo-image-picker';
import * as Location from 'expo-location';
import { reverseGeocodeWithOla } from '../../../utils/geo';
import { VendorProfileInfo } from '../../../api-client/types';
import { dusmintApi } from '../../../api-client/client';
import { useVendorAuthStore } from '../../../state/useVendorAuthStore';
import {
  MedicalComplianceFields,
  categoryIncludesMedicine,
} from '../../../components/MedicalComplianceFields';
import {
  BankAccountFields,
  BankVerificationResult,
  validatePanNumber,
  validateAadhaarNumber,
  ACCOUNT_REGEX,
  IFSC_REGEX,
} from '../../../components/BankAccountFields';
import { useKeyboardHeight } from '../../../components/KeyboardAwareScrollView';

interface Props {
  visible: boolean;
  vendor: VendorProfileInfo | null;
  onClose: () => void;
  onProfileUpdated: (updatedVendor: VendorProfileInfo) => void;
}

const CATEGORIES = [
  { id: 'groceries', label: 'Groceries' },
  { id: 'vegetables', label: 'Vegetables' },
  { id: 'fruits', label: 'Fruits' },
  { id: 'dairy', label: 'Dairy & Milk' },
  { id: 'bakery', label: 'Bakery' },
  { id: 'medicine', label: 'Medical Store' },
];

export const EditVendorModal: React.FC<Props> = ({
  visible,
  vendor,
  onClose,
  onProfileUpdated,
}) => {
  const insets = useSafeAreaInsets();
  const keyboardHeight = useKeyboardHeight();
  const bottomInset = Math.max(insets.bottom, 24) + 12;

  const [showModal, setShowModal] = useState(visible);
  const wasVisibleRef = useRef(false);
  const fadeAnim = useRef(new Animated.Value(0)).current;
  const slideAnim = useRef(new Animated.Value(600)).current;

  const [shopName, setShopName] = useState('');
  const [ownerName, setOwnerName] = useState('');
  const [panNumber, setPanNumber] = useState('');
  const [aadhaarNumber, setAadhaarNumber] = useState('');
  const [isEditingBank, setIsEditingBank] = useState(false);
  const [accountNumber, setAccountNumber] = useState('');
  const [confirmAccountNumber, setConfirmAccountNumber] = useState('');
  const [ifscCode, setIfscCode] = useState('');
  const [verifiedBank, setVerifiedBank] = useState<BankVerificationResult | null>(null);
  const [streetAddress, setStreetAddress] = useState('');
  const [address, setAddress] = useState('');
  const [lat, setLat] = useState<number | null>(null);
  const [lng, setLng] = useState<number | null>(null);
  const [detectedCity, setDetectedCity] = useState('');
  const [detectedArea, setDetectedArea] = useState('');
  const [locating, setLocating] = useState(false);
  const [category, setCategory] = useState('groceries');
  const [photoUri, setPhotoUri] = useState<string | null>(null);
  const [drugLicenseNo, setDrugLicenseNo] = useState('');
  const [pharmacistName, setPharmacistName] = useState('');
  const [drugLicensePhotoUri, setDrugLicensePhotoUri] = useState<string | null>(null);
  const [isSaving, setIsSaving] = useState(false);
  const [error, setError] = useState('');

  const hasMedicineCategory = categoryIncludesMedicine(category);

  useEffect(() => {
    if (visible && !wasVisibleRef.current) {
      wasVisibleRef.current = true;
      setShowModal(true);
      fadeAnim.setValue(0);
      slideAnim.setValue(600);
      Animated.parallel([
        Animated.timing(fadeAnim, {
          toValue: 1,
          duration: 250,
          useNativeDriver: true,
        }),
        Animated.spring(slideAnim, {
          toValue: 0,
          tension: 65,
          friction: 11,
          useNativeDriver: true,
        }),
      ]).start();

      if (vendor) {
        setShopName(vendor.name || '');
        setOwnerName(vendor.owner_name || '');
        setPanNumber('');
        setAadhaarNumber('');
        const hasLinkedBank = Boolean(vendor.bank_account_last4 && vendor.ifsc_code);
        setIsEditingBank(!hasLinkedBank);
        setAccountNumber('');
        setConfirmAccountNumber('');
        setIfscCode('');
        setVerifiedBank(null);
        setStreetAddress(vendor.street_address || '');
        setAddress(vendor.address || '');
        setLat(typeof vendor.lat === 'number' ? vendor.lat : null);
        setLng(typeof vendor.lng === 'number' ? vendor.lng : null);
        setDetectedCity(vendor.cluster_city || '');
        setDetectedArea('');
        setCategory(vendor.category || 'groceries');
        setDrugLicenseNo(vendor.drug_license_no || '');
        setPharmacistName(vendor.pharmacist_name || '');
        setDrugLicensePhotoUri(vendor.drug_license_photo_url || null);
        const existingPhoto =
          (vendor.shop_photo_urls && vendor.shop_photo_urls.length > 0
            ? vendor.shop_photo_urls[0]
            : null) ||
          useVendorAuthStore.getState().storePhotoUri ||
          null;
        setPhotoUri(existingPhoto);
        setError('');
      }
    } else if (!visible && wasVisibleRef.current) {
      wasVisibleRef.current = false;
      Animated.parallel([
        Animated.timing(fadeAnim, {
          toValue: 0,
          duration: 200,
          useNativeDriver: true,
        }),
        Animated.timing(slideAnim, {
          toValue: 600,
          duration: 200,
          useNativeDriver: true,
        }),
      ]).start(() => {
        setShowModal(false);
      });
    }
  }, [visible, vendor, fadeAnim, slideAnim]);

  const handleDismiss = () => {
    Animated.parallel([
      Animated.timing(fadeAnim, {
        toValue: 0,
        duration: 200,
        useNativeDriver: true,
      }),
      Animated.timing(slideAnim, {
        toValue: 600,
        duration: 200,
        useNativeDriver: true,
      }),
    ]).start(() => {
      setShowModal(false);
      onClose();
    });
  };

  const handlePickPhoto = async (fromCamera: boolean) => {
    try {
      const options: ImagePicker.ImagePickerOptions = {
        mediaTypes: ['images'],
        allowsEditing: true,
        aspect: [4, 3],
        quality: 0.35,
        base64: true,
      };

      let result;
      if (fromCamera) {
        const { status } = await ImagePicker.requestCameraPermissionsAsync();
        if (status !== 'granted') {
          Alert.alert('Camera Permission', 'Please allow camera access to take shop photos.');
          return;
        }
        result = await ImagePicker.launchCameraAsync(options);
      } else {
        const { status } = await ImagePicker.requestMediaLibraryPermissionsAsync();
        if (status !== 'granted') {
          Alert.alert('Gallery Permission', 'Please allow media library access to pick photos.');
          return;
        }
        result = await ImagePicker.launchImageLibraryAsync(options);
      }

      if (!result.canceled && result.assets && result.assets.length > 0) {
        const asset = result.assets[0];
        const picked = asset.base64
          ? `data:${asset.mimeType || 'image/jpeg'};base64,${asset.base64}`
          : asset.uri;
        setPhotoUri(picked);
      }
    } catch {
      Alert.alert('Photo Error', 'Could not open image picker.');
    }
  };

  const handleDetectGps = async () => {
    setLocating(true);
    try {
      const { status } = await Location.requestForegroundPermissionsAsync();
      if (status !== 'granted') {
        Alert.alert('Permission Required', 'Please allow location access to detect your shop GPS location.');
        return;
      }
      const loc = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced });
      const curLat = loc.coords.latitude;
      const curLng = loc.coords.longitude;
      setLat(curLat);
      setLng(curLng);
      const result = await reverseGeocodeWithOla(curLat, curLng);
      if (result.address) {
        setAddress(result.address);
      }
      setDetectedCity(result.city || '');
      setDetectedArea(result.area || '');
      setError('');
    } catch {
      Alert.alert('Location Error', 'Could not fetch current GPS location. Please edit manually.');
    } finally {
      setLocating(false);
    }
  };

  const handleSave = async () => {
    if (!shopName.trim()) {
      setError('Please enter shop name');
      return;
    }
    if (!ownerName.trim()) {
      setError('Please enter owner name');
      return;
    }
    const hasExistingKyc = Boolean(
      (vendor as any)?.kyc_submitted || vendor?.pan_number || vendor?.aadhaar_masked
    );
    const trimmedPan = panNumber.trim().toUpperCase();
    const trimmedAadhaar = aadhaarNumber.replace(/\D/g, '');
    const panChanged = trimmedPan.length > 0;
    const aadhaarChanged = trimmedAadhaar.length > 0;

    if ((panChanged || !hasExistingKyc) && !validatePanNumber(trimmedPan)) {
      setError('Please enter a valid 10-character PAN Card number');
      return;
    }
    if ((aadhaarChanged || !hasExistingKyc) && !validateAadhaarNumber(trimmedAadhaar)) {
      setError('Please enter a valid 12-digit Aadhaar Card number');
      return;
    }
    const cleanAc = accountNumber.replace(/\D/g, '');
    const cleanConfirmAc = confirmAccountNumber.replace(/\D/g, '');
    const cleanIfsc = ifscCode.toUpperCase().replace(/[^A-Z0-9]/g, '');
    if (isEditingBank) {
      if (!ACCOUNT_REGEX.test(cleanAc)) {
        setError('Please enter a valid Bank Account Number (9 to 18 digits)');
        return;
      }
      if (cleanAc !== cleanConfirmAc) {
        setError('Account Number and Confirm Account Number do not match');
        return;
      }
      if (!IFSC_REGEX.test(cleanIfsc)) {
        setError('Please enter a valid 11-character IFSC Code');
        return;
      }
      if (
        !verifiedBank ||
        !verifiedBank.verified ||
        verifiedBank.accountNumber !== cleanAc ||
        verifiedBank.ifscCode !== cleanIfsc
      ) {
        setError('Please verify and confirm the Bank Account details before saving');
        return;
      }
    }
    if (hasMedicineCategory && drugLicenseNo.trim().length < 3) {
      setError('Please enter a valid Drug License No. for your Medical Store');
      return;
    }
    if (hasMedicineCategory && pharmacistName.trim().length < 2) {
      setError('Please enter the Registered Pharmacist Name');
      return;
    }

    if (!vendor?.id) {
      Alert.alert('Error', 'Vendor record not loaded');
      return;
    }

    try {
      setIsSaving(true);
      setError('');
      const cleanPan = panNumber.trim().toUpperCase();
      const cleanAadhaar = aadhaarNumber.replace(/\D/g, '');
      const res = await dusmintApi.updateVendorProfile(vendor.id, {
        shopName: shopName.trim(),
        ownerName: ownerName.trim(),
        ...(cleanPan ? { panNumber: cleanPan } : {}),
        ...(cleanAadhaar ? { aadhaarNumber: cleanAadhaar } : {}),
        ...(isEditingBank && verifiedBank
          ? {
              accountNumber: verifiedBank.accountNumber,
              ifscCode: verifiedBank.ifscCode,
              bankName: verifiedBank.bankName,
              branchName: verifiedBank.branchName,
              accountHolderName: verifiedBank.accountHolderName,
              bankVerified: verifiedBank.verified,
              razorpayContactId: verifiedBank.razorpayContactId,
              razorpayFundAccountId: verifiedBank.razorpayFundAccountId,
            }
          : {}),
        category,
        streetAddress: streetAddress.trim() || undefined,
        address: address.trim() || undefined,
        ...(lat !== null && lng !== null ? { lat, lng } : {}),
        ...(detectedCity ? { city: detectedCity } : {}),
        ...(detectedArea ? { area: detectedArea } : {}),
        shopPhotoUrls: photoUri ? [photoUri] : undefined,
        ...(hasMedicineCategory
          ? {
              drugLicenseNo: drugLicenseNo.trim(),
              pharmacistName: pharmacistName.trim(),
              drugLicensePhoto: drugLicensePhotoUri || undefined,
            }
          : {}),
      });

      const persistedPhotos =
        res.vendor?.shop_photo_urls && res.vendor.shop_photo_urls.length > 0
          ? res.vendor.shop_photo_urls
          : photoUri
          ? [photoUri]
          : vendor.shop_photo_urls;

      if (persistedPhotos && persistedPhotos.length > 0) {
        useVendorAuthStore.getState().setStorePhotoUri(persistedPhotos[0]);
      }

      const updatedVendor: VendorProfileInfo = {
        ...vendor,
        ...(res.vendor || {}),
        name: shopName.trim(),
        owner_name: ownerName.trim(),
        pan_number: res.vendor?.pan_number ?? (cleanPan ? `${cleanPan.slice(0, 2)}******${cleanPan.slice(-2)}` : vendor.pan_number),
        aadhaar_masked:
          res.vendor?.aadhaar_masked ??
          (cleanAadhaar ? `XXXX XXXX ${cleanAadhaar.slice(-4)}` : vendor.aadhaar_masked),
        ...(isEditingBank && verifiedBank
          ? {
              bank_name: res.vendor?.bank_name ?? verifiedBank.bankName,
              branch_name: res.vendor?.branch_name ?? verifiedBank.branchName,
              ifsc_code: res.vendor?.ifsc_code ?? verifiedBank.ifscCode,
              account_holder_name:
                res.vendor?.account_holder_name ?? verifiedBank.accountHolderName,
              bank_account_last4:
                res.vendor?.bank_account_last4 ?? verifiedBank.accountNumber.slice(-4),
              bank_account_masked:
                res.vendor?.bank_account_masked ??
                `•••• ${verifiedBank.accountNumber.slice(-4)}`,
              bank_verified: res.vendor?.bank_verified ?? verifiedBank.verified,
              bank_or_upi:
                res.vendor?.bank_or_upi ??
                `${verifiedBank.bankName} •••• ${verifiedBank.accountNumber.slice(-4)}`,
              payout_mode: 'bank',
            }
          : {}),
        category,
        street_address: streetAddress.trim() || vendor.street_address,
        address: address.trim() || vendor.address,
        shop_photo_urls: persistedPhotos,
        ...(hasMedicineCategory
          ? {
              drug_license_no: res.vendor?.drug_license_no ?? drugLicenseNo.trim(),
              pharmacist_name: res.vendor?.pharmacist_name ?? pharmacistName.trim(),
              drug_license_photo_url:
                res.vendor?.drug_license_photo_url ?? drugLicensePhotoUri ?? vendor.drug_license_photo_url,
            }
          : {}),
      };

      onProfileUpdated(updatedVendor);
      useVendorAuthStore.getState().setActiveVendor(updatedVendor);
      if (res.sharedBankWarning && res.sharedBankMessage) {
        Alert.alert('Shared Bank Account Notice', res.sharedBankMessage);
      }
      handleDismiss();
    } catch (err: any) {
      setError(err?.response?.data?.message || err?.message || 'Network error, could not save profile');
    } finally {
      setIsSaving(false);
    }
  };

  if (!showModal && !visible) return null;

  return (
    <Modal
      visible={showModal}
      transparent
      animationType="none"
      onRequestClose={handleDismiss}
      statusBarTranslucent
    >
      <View style={[styles.modalRoot, keyboardHeight > 0 && { paddingBottom: keyboardHeight }]}>
        {/* Full-screen static dark backdrop that ONLY smoothly fades in */}
        <TouchableWithoutFeedback onPress={handleDismiss}>
          <Animated.View style={[styles.backdrop, { opacity: fadeAnim }]} />
        </TouchableWithoutFeedback>

        {/* Sliding Bottom Sheet */}
        <Animated.View
          style={[
            styles.sheet,
            {
              paddingBottom: keyboardHeight > 0 ? 12 : bottomInset,
              transform: [{ translateY: slideAnim }],
            },
          ]}
        >
          <KeyboardAvoidingView
            style={{ maxHeight: '100%', flexShrink: 1 }}
            behavior={Platform.OS === 'ios' ? 'padding' : undefined}
          >
            {/* Header */}
            <View style={styles.header}>
              <Text style={styles.title}>Edit Shop Details</Text>
              <TouchableOpacity
                onPress={handleDismiss}
                style={styles.closeBtn}
                hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
              >
                <Ionicons name="close" size={22} color="#0F172A" />
              </TouchableOpacity>
            </View>

            {error ? (
              <View style={styles.errorBox}>
                <Ionicons name="alert-circle" size={16} color="#DC2626" />
                <Text style={styles.errorText}>{error}</Text>
              </View>
            ) : null}

            <ScrollView
              style={{ flexShrink: 1 }}
              showsVerticalScrollIndicator={false}
              contentContainerStyle={styles.scrollContent}
              keyboardShouldPersistTaps="handled"
              keyboardDismissMode="none"
            >
              {/* Shop Name */}
              <View style={styles.inputGroup}>
                <Text style={styles.label}>Shop Name</Text>
                <TextInput
                  style={styles.input}
                  value={shopName}
                  onChangeText={(t) => {
                    setShopName(t);
                    setError('');
                  }}
                  placeholder="Enter your shop name"
                  placeholderTextColor="#94A3B8"
                />
              </View>

              {/* Owner Name */}
              <View style={styles.inputGroup}>
                <Text style={styles.label}>Owner Name</Text>
                <TextInput
                  style={styles.input}
                  value={ownerName}
                  onChangeText={(t) => {
                    setOwnerName(t);
                    setError('');
                  }}
                  placeholder="Enter owner full name"
                  placeholderTextColor="#94A3B8"
                />
              </View>

              {/* Owner KYC: PAN & Aadhaar */}
              <View style={styles.inputGroup}>
                <Text style={styles.label}>
                  {vendor?.pan_number ? `PAN Card (${vendor.pan_number}) — Enter to change` : 'PAN Card Number *'}
                </Text>
                <TextInput
                  style={styles.input}
                  value={panNumber}
                  onChangeText={(t) => {
                    setPanNumber(t.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 10));
                    setError('');
                  }}
                  placeholder={vendor?.pan_number ? 'Leave blank to keep existing PAN' : 'Enter 10-character PAN number'}
                  placeholderTextColor="#94A3B8"
                  autoCapitalize="characters"
                  maxLength={10}
                />
              </View>

              <View style={styles.inputGroup}>
                <Text style={styles.label}>
                  {vendor?.aadhaar_masked ? `Aadhaar (${vendor.aadhaar_masked}) — Enter to change` : 'Aadhaar Card Number *'}
                </Text>
                <TextInput
                  style={styles.input}
                  value={aadhaarNumber}
                  onChangeText={(t) => {
                    setAadhaarNumber(t.replace(/\D/g, '').slice(0, 12));
                    setError('');
                  }}
                  placeholder={vendor?.aadhaar_masked ? 'Leave blank to keep existing Aadhaar' : '12-digit Aadhaar number'}
                  placeholderTextColor="#94A3B8"
                  keyboardType="number-pad"
                  maxLength={12}
                />
              </View>

              {/* Store Category Selector */}
              <View style={styles.inputGroup}>
                <Text style={styles.label}>Shop Categories</Text>
                <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
                  {CATEGORIES.map((cat) => {
                    const selectedSet = new Set(
                      category.split(',').map((c) => c.trim().toLowerCase()).filter(Boolean)
                    );
                    const active = selectedSet.has(cat.id);
                    return (
                      <TouchableOpacity
                        key={cat.id}
                        activeOpacity={0.75}
                        onPress={() => {
                          if (selectedSet.has(cat.id)) {
                            if (selectedSet.size > 1) selectedSet.delete(cat.id);
                          } else {
                            selectedSet.add(cat.id);
                          }
                          setCategory(Array.from(selectedSet).join(','));
                          setError('');
                        }}
                        style={{
                          paddingHorizontal: 12,
                          paddingVertical: 7,
                          borderRadius: 20,
                          borderWidth: 1.2,
                          borderColor: active ? '#047A36' : '#CBD5E1',
                          backgroundColor: active ? '#ECFDF5' : '#FFFFFF',
                          alignItems: 'center',
                          justifyContent: 'center',
                          flexShrink: 0,
                        }}
                      >
                        <Text
                          style={{
                            fontSize: 12.5,
                            lineHeight: 16,
                            includeFontPadding: false,
                            textAlignVertical: 'center',
                            fontFamily: 'PlusJakartaSans-SemiBold',
                            color: active ? '#047A36' : '#475569',
                          }}
                        >
                          {cat.label}
                        </Text>
                      </TouchableOpacity>
                    );
                  })}
                </View>
              </View>

              {/* Manual Street Address */}
              <View style={styles.inputGroup}>
                <Text style={styles.label}>Street Address</Text>
                <TextInput
                  style={[styles.input, { minHeight: 60, textAlignVertical: 'top' }]}
                  value={streetAddress}
                  onChangeText={(t) => {
                    setStreetAddress(t);
                    setError('');
                  }}
                  placeholder="Street address"
                  placeholderTextColor="#94A3B8"
                  multiline
                />
              </View>

              {/* Shop Address (Auto-Fetched) */}
              <View style={styles.inputGroup}>
                <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 6 }}>
                  <Text style={[styles.label, { marginBottom: 0 }]}>Fetched Location Address</Text>
                  <TouchableOpacity
                    onPress={handleDetectGps}
                    disabled={locating}
                    activeOpacity={0.75}
                    style={{
                      flexDirection: 'row',
                      alignItems: 'center',
                      justifyContent: 'center',
                      backgroundColor: '#ECFDF5',
                      borderWidth: 1,
                      borderColor: '#A7F3D0',
                      borderRadius: 14,
                      paddingHorizontal: 10,
                      paddingVertical: 5,
                      flexShrink: 0,
                    }}
                  >
                    {locating ? (
                      <ActivityIndicator size="small" color="#047A36" style={{ marginRight: 5 }} />
                    ) : (
                      <Ionicons name="locate" size={14} color="#047A36" style={{ marginRight: 4 }} />
                    )}
                    <Text style={{ fontSize: 12, lineHeight: 15, includeFontPadding: false, textAlignVertical: 'center', fontFamily: 'PlusJakartaSans-SemiBold', color: '#047A36' }}>
                      {locating ? 'Locating...' : 'Update GPS'}
                    </Text>
                  </TouchableOpacity>
                </View>
                <TextInput
                  style={[styles.input, { minHeight: 60, textAlignVertical: 'top' }]}
                  value={address}
                  onChangeText={(t) => {
                    setAddress(t);
                    setDetectedCity('');
                    setDetectedArea('');
                    setError('');
                  }}
                  placeholder="Enter complete shop address"
                  placeholderTextColor="#94A3B8"
                  multiline
                />
              </View>

              {/* Shop Picture */}
              <View style={styles.inputGroup}>
                <Text style={styles.label}>Shop Picture</Text>
                {photoUri ? (
                  <View style={styles.photoPreviewBox}>
                    <Image
                      source={{ uri: photoUri }}
                      style={styles.editPhotoPreview}
                      resizeMode="cover"
                      onError={() => setPhotoUri(null)}
                    />
                    <View style={styles.photoBtnRow}>
                      <TouchableOpacity
                        style={styles.photoActionBtn}
                        onPress={() => handlePickPhoto(true)}
                        activeOpacity={0.8}
                      >
                        <Ionicons name="camera-outline" size={14} color="#0F172A" style={{ marginRight: 4 }} />
                        <Text style={styles.photoActionText}>Take New</Text>
                      </TouchableOpacity>
                      <TouchableOpacity
                        style={styles.photoActionBtn}
                        onPress={() => handlePickPhoto(false)}
                        activeOpacity={0.8}
                      >
                        <Ionicons name="images" size={14} color="#0F172A" style={{ marginRight: 4 }} />
                        <Text style={styles.photoActionText}>From Gallery</Text>
                      </TouchableOpacity>
                    </View>
                  </View>
                ) : (
                  <View style={styles.noPhotoBox}>
                    <TouchableOpacity
                      style={styles.attachBtn}
                      onPress={() => handlePickPhoto(true)}
                      activeOpacity={0.8}
                    >
                      <Ionicons name="camera-outline" size={16} color="#FFFFFF" style={{ marginRight: 6 }} />
                      <Text style={styles.attachBtnText}>Take Photo</Text>
                    </TouchableOpacity>
                    <TouchableOpacity
                      style={[styles.attachBtn, styles.attachBtnSecondary]}
                      onPress={() => handlePickPhoto(false)}
                      activeOpacity={0.8}
                    >
                      <Ionicons name="images-outline" size={16} color="#0F172A" style={{ marginRight: 6 }} />
                      <Text style={styles.attachBtnSecondaryText}>Gallery</Text>
                    </TouchableOpacity>
                  </View>
                )}
              </View>

              {/* Conditional Medical Store Compliance (ONLY for Medical Stores) */}
              {hasMedicineCategory && (
                <MedicalComplianceFields
                  drugLicenseNo={drugLicenseNo}
                  onChangeDrugLicenseNo={(t) => {
                    setDrugLicenseNo(t);
                    setError('');
                  }}
                  pharmacistName={pharmacistName}
                  onChangePharmacistName={(t) => {
                    setPharmacistName(t);
                    setError('');
                  }}
                  drugLicensePhotoUri={drugLicensePhotoUri}
                  onChangeDrugLicensePhotoUri={setDrugLicensePhotoUri}
                />
              )}

              {/* Payout & Bank Account */}
              <View style={styles.inputGroup}>
                <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 6 }}>
                  <Text style={[styles.label, { marginBottom: 0 }]}>Payout & Bank Account *</Text>
                  {isEditingBank && Boolean(vendor?.bank_account_last4 && vendor?.ifsc_code) && (
                    <TouchableOpacity
                      onPress={() => {
                        setIsEditingBank(false);
                        setError('');
                      }}
                    >
                      <Text style={{ fontSize: 12, color: '#047A36', fontFamily: 'PlusJakartaSans-Medium' }}>
                        Keep Current
                      </Text>
                    </TouchableOpacity>
                  )}
                </View>

                {!isEditingBank && vendor?.bank_account_last4 ? (
                  <View style={styles.linkedBankCard}>
                    <View style={{ flex: 1 }}>
                      <Text style={styles.linkedBankTitle}>
                        {vendor.bank_name || 'Bank Account'} ({vendor.bank_account_masked || `•••• ${vendor.bank_account_last4}`})
                      </Text>
                      <Text style={styles.linkedBankSub}>
                        IFSC: {vendor.ifsc_code || '—'} • {vendor.account_holder_name || ownerName || 'Verified'}
                      </Text>
                    </View>
                    <TouchableOpacity
                      style={styles.changeBankBtn}
                      onPress={() => setIsEditingBank(true)}
                      activeOpacity={0.8}
                    >
                      <Text style={styles.changeBankBtnText}>Change</Text>
                    </TouchableOpacity>
                  </View>
                ) : (
                  <BankAccountFields
                    ownerName={ownerName}
                    phone={vendor?.owner_phone}
                    vendorId={vendor?.id}
                    accountNumber={accountNumber}
                    onChangeAccountNumber={(val) => {
                      setAccountNumber(val);
                      setError('');
                    }}
                    confirmAccountNumber={confirmAccountNumber}
                    onChangeConfirmAccountNumber={(val) => {
                      setConfirmAccountNumber(val);
                      setError('');
                    }}
                    ifscCode={ifscCode}
                    onChangeIfscCode={(val) => {
                      setIfscCode(val);
                      setError('');
                    }}
                    verifiedBank={verifiedBank}
                    onVerifiedBankChange={setVerifiedBank}
                  />
                )}
              </View>

            </ScrollView>

            {/* Fixed Footer Save Button */}
            <View style={{ paddingTop: 12 }}>
              <TouchableOpacity
                style={[styles.saveBtn, isSaving && styles.saveBtnDisabled]}
                onPress={handleSave}
                disabled={isSaving}
                activeOpacity={0.85}
              >
                {isSaving ? (
                  <ActivityIndicator size="small" color="#FFFFFF" />
                ) : (
                  <Text style={styles.saveBtnText}>Save Changes</Text>
                )}
              </TouchableOpacity>
            </View>
          </KeyboardAvoidingView>
        </Animated.View>
      </View>
    </Modal>
  );
};

const styles = StyleSheet.create({
  modalRoot: {
    flex: 1,
    justifyContent: 'flex-end',
  },
  backdrop: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: 'rgba(0,0,0,0.5)',
  },
  sheet: {
    backgroundColor: '#FFFFFF',
    borderTopLeftRadius: 28,
    borderTopRightRadius: 28,
    paddingHorizontal: 20,
    paddingTop: 20,
    maxHeight: '85%',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: -4 },
    shadowOpacity: 0.15,
    shadowRadius: 12,
    elevation: 10,
  },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 16,
  },
  title: {
    fontFamily: 'PlusJakartaSans-Medium',
    fontSize: 20,
    color: '#0F172A',
    letterSpacing: -0.4,
  },
  closeBtn: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: '#F1F5F9',
    alignItems: 'center',
    justifyContent: 'center',
  },
  errorBox: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#FEE2E2',
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 10,
    marginBottom: 14,
    gap: 8,
  },
  errorText: {
    fontSize: 12,
    lineHeight: 16,
    includeFontPadding: false,
    textAlignVertical: 'center',
    color: '#DC2626',
    fontFamily: 'PlusJakartaSans-Medium',
    flex: 1,
  },
  scrollContent: {
    paddingBottom: 20,
  },
  inputGroup: {
    marginBottom: 16,
  },
  label: {
    fontSize: 13,
    fontFamily: 'PlusJakartaSans-Medium',
    color: '#334155',
    marginBottom: 6,
    letterSpacing: 0.5,
  },
  input: {
    backgroundColor: '#F8FAFC',
    borderWidth: 1.5,
    borderColor: '#E2E8F0',
    borderRadius: 14,
    paddingHorizontal: 14,
    paddingVertical: 13,
    fontSize: 16,
    color: '#0F172A',
    fontFamily: 'PlusJakartaSans-Medium',
  },
  fieldHint: {
    fontSize: 13,
    color: '#475569',
    marginTop: 4,
    lineHeight: 18,
  },
  linkedBankCard: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#ECFDF5',
    borderWidth: 1,
    borderColor: '#A7F3D0',
    borderRadius: 14,
    paddingHorizontal: 14,
    paddingVertical: 12,
    gap: 10,
  },
  linkedBankTitle: {
    fontSize: 14,
    fontFamily: 'PlusJakartaSans-Medium',
    color: '#0F172A',
  },
  linkedBankSub: {
    fontSize: 12,
    color: '#047A36',
    marginTop: 2,
  },
  changeBankBtn: {
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#A7F3D0',
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },
  changeBankBtnText: {
    fontSize: 12,
    lineHeight: 15,
    includeFontPadding: false,
    textAlignVertical: 'center',
    fontFamily: 'PlusJakartaSans-Medium',
    color: '#047A36',
  },
  categoryRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  catChip: {
    paddingHorizontal: 14,
    paddingVertical: 9,
    borderRadius: 12,
    backgroundColor: '#F1F5F9',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },
  catChipActive: {
    backgroundColor: '#ECFDF5',
    borderColor: '#A7F3D0',
  },
  catChipText: {
    fontSize: 14,
    lineHeight: 18,
    includeFontPadding: false,
    textAlignVertical: 'center',
    fontFamily: 'PlusJakartaSans-Medium',
    color: '#334155',
  },
  catChipTextActive: {
    color: '#047A36',
    fontFamily: 'PlusJakartaSans-Medium',
  },
  photoPreviewBox: {
    borderRadius: 14,
    overflow: 'hidden',
    backgroundColor: '#F8FAFC',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    padding: 8,
  },
  editPhotoPreview: {
    width: '100%',
    height: 120,
    borderRadius: 10,
    backgroundColor: '#E2E8F0',
  },
  photoBtnRow: {
    flexDirection: 'row',
    gap: 8,
    marginTop: 8,
  },
  photoActionBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#CBD5E1',
    borderRadius: 8,
    paddingVertical: 7,
  },
  photoActionText: {
    fontSize: 13,
    lineHeight: 16,
    includeFontPadding: false,
    textAlignVertical: 'center',
    fontFamily: 'PlusJakartaSans-Medium',
    color: '#0F172A',
  },
  noPhotoBox: {
    flexDirection: 'row',
    gap: 10,
  },
  attachBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#047A36',
    borderRadius: 12,
    paddingVertical: 12,
  },
  attachBtnText: {
    color: '#FFFFFF',
    fontSize: 14,
    lineHeight: 18,
    includeFontPadding: false,
    textAlignVertical: 'center',
    fontFamily: 'PlusJakartaSans-Medium',
  },
  attachBtnSecondary: {
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#CBD5E1',
  },
  attachBtnSecondaryText: {
    color: '#0F172A',
    fontSize: 14,
    lineHeight: 18,
    includeFontPadding: false,
    textAlignVertical: 'center',
    fontFamily: 'PlusJakartaSans-Medium',
  },
  saveBtn: {
    backgroundColor: '#047A36',
    borderRadius: 14,
    paddingVertical: 14,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 8,
    shadowColor: '#047A36',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.25,
    shadowRadius: 8,
    elevation: 4,
  },
  saveBtnDisabled: {
    opacity: 0.6,
  },
  saveBtnText: {
    color: '#FFFFFF',
    fontSize: 16,
    lineHeight: 20,
    includeFontPadding: false,
    textAlignVertical: 'center',
    fontFamily: 'PlusJakartaSans-Medium',
  },
});
