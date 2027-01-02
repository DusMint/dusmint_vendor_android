import React, { useState, useEffect } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  ScrollView,
  TextInput,
  Image,
  ActivityIndicator,
  Alert,
  KeyboardAvoidingView,
  Platform,
  BackHandler,
  Modal,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { StatusBar } from 'expo-status-bar';
import { Ionicons } from '@expo/vector-icons';
import * as Location from 'expo-location';
import { reverseGeocodeWithOla } from '../../utils/geo';
import { dusmintApi } from '../../api-client/client';
import { useVendorAuthStore } from '../../state/useVendorAuthStore';
import {
  MedicalComplianceFields,
  categoryIncludesMedicine,
} from '../../components/MedicalComplianceFields';
import {
  BankAccountFields,
  BankVerificationResult,
  validatePanNumber,
  validateAadhaarNumber,
} from '../../components/BankAccountFields';
import { KeyboardAwareScrollView } from '../../components/KeyboardAwareScrollView';

// Safe dynamic loader to prevent fatal crash if running an older APK without ExponentImagePicker compiled
let ImagePicker: any = null;
try {
  ImagePicker = require('expo-image-picker');
} catch { }

interface VendorOnboardingProps {
  route: any;
  navigation: any;
}

export const VendorOnboardingScreen: React.FC<VendorOnboardingProps> = ({
  route,
  navigation,
}) => {
  const { phone: routePhone, authUserId } = route.params || {};
  const user = useVendorAuthStore((s) => s.user);
  const setHasActiveVendor = useVendorAuthStore((s) => s.setHasActiveVendor);
  const logout = useVendorAuthStore((s) => s.logout);

  const phone = routePhone || user?.phone || '';

  // Sub-step state: null = Collective Hub, 1 = Owner, 2 = Shop, 3 = Photo, 4 = UPI
  const [activeStep, setActiveStep] = useState<number | null>(null);

  // Form Fields - Always start fresh without auto-filling previous names
  const [ownerName, setOwnerName] = useState('');
  const [email, setEmail] = useState('');
  const [panNumber, setPanNumber] = useState('');
  const [aadhaarNumber, setAadhaarNumber] = useState('');
  const [shopName, setShopName] = useState('');
  const [selectedCategories, setSelectedCategories] = useState<string[]>([]);
  const [showCategoryDropdown, setShowCategoryDropdown] = useState(false);
  const category = selectedCategories.join(',');
  const [streetAddress, setStreetAddress] = useState('');
  const [address, setAddress] = useState('');
  const [detectedCity, setDetectedCity] = useState('');
  const [detectedArea, setDetectedArea] = useState('');
  const [lat, setLat] = useState<number | null>(null);
  const [lng, setLng] = useState<number | null>(null);
  const [shopPhotoUri, setShopPhotoUri] = useState<string | null>(null);
  const [accountNumber, setAccountNumber] = useState('');
  const [confirmAccountNumber, setConfirmAccountNumber] = useState('');
  const [ifscCode, setIfscCode] = useState('');
  const [verifiedBank, setVerifiedBank] = useState<BankVerificationResult | null>(null);
  const [drugLicenseNo, setDrugLicenseNo] = useState('');
  const [pharmacistName, setPharmacistName] = useState('');
  const [drugLicensePhotoUri, setDrugLicensePhotoUri] = useState<string | null>(null);

  const hasMedicineCategory = categoryIncludesMedicine(selectedCategories);

  // UI state
  const [locating, setLocating] = useState(false);
  const [checkingKyc, setCheckingKyc] = useState(false);
  const [kycError, setKycError] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [isLogoutModalOpen, setIsLogoutModalOpen] = useState(false);
  const [isExitModalOpen, setIsExitModalOpen] = useState(false);
  const [isActivatedModalOpen, setIsActivatedModalOpen] = useState(false);

  // Step completions
  const isPanValid = validatePanNumber(panNumber);
  const isAadhaarValid = validateAadhaarNumber(aadhaarNumber);
  const isStep1Done = Boolean(ownerName.trim().length >= 2 && isPanValid && isAadhaarValid && !kycError);
  const isMedicalComplianceDone =
    !hasMedicineCategory ||
    Boolean(drugLicenseNo.trim().length >= 3 && pharmacistName.trim().length >= 2);
  const isStep2Done = Boolean(
    shopName.trim().length >= 2 &&
    selectedCategories.length > 0 &&
    streetAddress.trim().length >= 3 &&
    address.trim().length >= 5 &&
    isMedicalComplianceDone
  );
  const isStep3Done = Boolean(shopPhotoUri);
  const isStep4Done = Boolean(
    verifiedBank?.verified && verifiedBank.accountNumber && verifiedBank.ifscCode
  );

  const completedCount = [isStep1Done, isStep2Done, isStep3Done, isStep4Done].filter(Boolean).length;
  const progressPercent = (completedCount / 4) * 100;
  const isAllComplete = completedCount === 4;

  // Auto-detect location via GPS & Ola Maps
  const handleAutoLocate = async () => {
    setLocating(true);
    try {
      const { status } = await Location.requestForegroundPermissionsAsync();
      if (status !== 'granted') {
        Alert.alert(
          'Permission Required',
          'Please allow location access to auto-detect your shop address.'
        );
        setLocating(false);
        return;
      }

      const loc = await Location.getCurrentPositionAsync({
        accuracy: Location.Accuracy.Balanced,
      });

      const currentLat = loc.coords.latitude;
      const currentLng = loc.coords.longitude;
      setLat(currentLat);
      setLng(currentLng);

      const result = await reverseGeocodeWithOla(currentLat, currentLng);
      if (result.address) {
        setAddress(result.address);
      }
      if (result.city) {
        setDetectedCity(result.city);
      }
      if (result.area) {
        setDetectedArea(result.area);
      }
    } catch {
      Alert.alert('Location Error', 'Unable to fetch current GPS. Please type the address manually.');
    } finally {
      setLocating(false);
    }
  };

  // Image Picking
  const handlePickPhoto = async (fromCamera: boolean) => {
    if (!ImagePicker || !ImagePicker.launchImageLibraryAsync) {
      Alert.alert(
        'Camera / Gallery Unavailable',
        'Please update the app build to enable camera and gallery uploads.'
      );
      return;
    }

    try {
      const options: any = {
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
        const pickedUri = asset.base64
          ? `data:${asset.mimeType || 'image/jpeg'};base64,${asset.base64}`
          : asset.uri;
        setShopPhotoUri(pickedUri);
        useVendorAuthStore.getState().setStorePhotoUri(pickedUri);
      }
    } catch {
      Alert.alert('Photo Error', 'Could not open image picker.');
    }
  };

  // Final Onboarding Submit
  const handleFinalSubmit = async () => {
    if (!isAllComplete) {
      Alert.alert('Incomplete Onboarding', 'Please complete all 4 checklist steps before submitting.');
      return;
    }

    setSubmitting(true);

    try {
      const payload = {
        ownerName: ownerName.trim(),
        ownerPhone: phone,
        email: email.trim() || undefined,
        panNumber: panNumber.trim().toUpperCase(),
        aadhaarNumber: aadhaarNumber.replace(/\D/g, ''),
        shopName: shopName.trim(),
        category,
        streetAddress: streetAddress.trim(),
        address: address.trim(),
        ...(detectedCity ? { city: detectedCity } : {}),
        ...(detectedArea ? { area: detectedArea } : {}),
        ...(lat !== null && lng !== null ? { lat, lng } : {}),
        shopPhotoUrls: shopPhotoUri ? [shopPhotoUri] : [],
        accountNumber: verifiedBank!.accountNumber,
        confirmAccountNumber: verifiedBank!.accountNumber,
        ifscCode: verifiedBank!.ifscCode,
        bankName: verifiedBank!.bankName,
        branchName: verifiedBank!.branchName,
        accountHolderName: verifiedBank!.accountHolderName,
        razorpayContactId: verifiedBank!.razorpayContactId,
        razorpayFundAccountId: verifiedBank!.razorpayFundAccountId,
        bankVerificationMethod: verifiedBank!.method || 'ifsc_check',
        bankVerified: verifiedBank!.verified,
        authUserId,
        ...(hasMedicineCategory
          ? {
            drugLicenseNo: drugLicenseNo.trim(),
            pharmacistName: pharmacistName.trim(),
            drugLicensePhoto: drugLicensePhotoUri || undefined,
          }
          : {}),
      };

      const res = await dusmintApi.submitVendorOnboarding(payload);
      setSubmitting(false);

      const savedVendorData = res.vendor || {
        name: payload.shopName,
        owner_name: payload.ownerName,
        owner_phone: payload.ownerPhone,
        pan_number: payload.panNumber,
        aadhaar_number: payload.aadhaarNumber,
        street_address: payload.streetAddress,
        address: payload.address,
        bank_name: payload.bankName,
        branch_name: payload.branchName,
        ifsc_code: payload.ifscCode,
        bank_account_last4: payload.accountNumber.slice(-4),
        bank_account_masked: `•••• ${payload.accountNumber.slice(-4)}`,
        account_holder_name: payload.accountHolderName,
        bank_verified: true,
        bank_or_upi: `${payload.bankName} •••• ${payload.accountNumber.slice(-4)}`,
        category: payload.category,
        lat: payload.lat,
        lng: payload.lng,
        cluster_city: res.vendor?.cluster_city || detectedCity || undefined,
        cluster_name: res.vendor?.cluster_name || undefined,
        shop_photo_urls: payload.shopPhotoUrls,
        is_open: true,
        ...(hasMedicineCategory
          ? {
            drug_license_no: payload.drugLicenseNo,
            pharmacist_name: payload.pharmacistName,
            drug_license_photo_url: drugLicensePhotoUri || undefined,
            is_drug_license_verified: false,
          }
          : {}),
      };
      useVendorAuthStore.getState().setActiveVendor(savedVendorData);
      if (shopPhotoUri) {
        useVendorAuthStore.getState().setStorePhotoUri(shopPhotoUri);
      }

      if (res.success) {
        setHasActiveVendor(true);
        setIsActivatedModalOpen(true);
      } else {
        setHasActiveVendor(true);
        navigation.reset({ index: 0, routes: [{ name: 'Tabs' }] });
      }
    } catch (err: any) {
      setSubmitting(false);
      Alert.alert(
        'Onboarding Failed',
        err?.response?.data?.message ||
        err?.message ||
        'Could not submit your shop details. Please check your connection and try again.'
      );
    }
  };

  // Exit App handler (custom in-UI modal)
  const handleExitApp = () => {
    setIsExitModalOpen(true);
  };

  // Hardware back press listener: exits current sub-step or prompts to close the app
  useEffect(() => {
    const onBackPress = () => {
      if (activeStep !== null) {
        setActiveStep(null);
        return true;
      }
      handleExitApp();
      return true;
    };

    const sub = BackHandler.addEventListener('hardwareBackPress', onBackPress);
    return () => sub.remove();
  }, [activeStep]);

  const handleSaveStep1 = async () => {
    if (!isStep1Done || checkingKyc) return;
    setKycError('');
    setCheckingKyc(true);
    try {
      await dusmintApi.checkVendorKyc({
        panNumber: panNumber.trim().toUpperCase(),
        aadhaarNumber: aadhaarNumber.replace(/\D/g, ''),
      });
      setActiveStep(null);
    } catch (err: any) {
      if (err?.response?.status === 409) {
        const msg =
          err?.response?.data?.message ||
          'This PAN or Aadhaar number is already registered with another shop on DusMint.';
        setKycError(msg);
        Alert.alert('Duplicate KYC Not Allowed', msg);
      } else {
        setActiveStep(null);
      }
    } finally {
      setCheckingKyc(false);
    }
  };

  // =========================================================================
  // SUB-STEP 1: OWNER PROFILE
  // =========================================================================
  const renderStep1 = () => (
    <KeyboardAwareScrollView
      style={styles.subStepScroll}
      contentContainerStyle={styles.subStepContent}
      showsVerticalScrollIndicator={false}
    >
      {/* Header beside back icon, no description below */}
      <View style={styles.headerRow}>
        <TouchableOpacity
          onPress={() => setActiveStep(null)}
          style={styles.backButton}
          activeOpacity={0.7}
        >
          <Ionicons name="arrow-back" size={22} color="#0F172A" />
        </TouchableOpacity>
        <Text style={styles.headerTitle}>Owner Profile</Text>
      </View>

      <View style={styles.fieldBox}>
        <Text style={styles.fieldLabel}>FULL NAME *</Text>
        <TextInput
          style={styles.textInput}
          placeholder="Enter your full name"
          placeholderTextColor="#94A3B8"
          value={ownerName}
          onChangeText={setOwnerName}
          autoCapitalize="words"
        />
      </View>

      <View style={styles.fieldBox}>
        <Text style={styles.fieldLabel}>MOBILE NUMBER</Text>
        <View style={styles.lockedFieldRow}>
          <Ionicons name="lock-closed-outline" size={15} color="#0F172A" style={{ marginRight: 8 }} />
          <Text style={styles.lockedPhoneText}>{phone}</Text>
          <View style={styles.verifiedTag}>
            <Text style={styles.verifiedTagText}>Verified</Text>
          </View>
        </View>
      </View>

      <View style={styles.fieldBox}>
        <Text style={styles.fieldLabel}>PAN CARD NUMBER *</Text>
        <TextInput
          style={styles.textInput}
          placeholder="Enter 10-character PAN number"
          placeholderTextColor="#94A3B8"
          value={panNumber}
          onChangeText={(t) => {
            setPanNumber(t.toUpperCase().replace(/[^A-Z0-9]/g, ''));
            if (kycError) setKycError('');
          }}
          autoCapitalize="characters"
          maxLength={10}
        />
        {panNumber.length > 0 && !isPanValid ? (
          <Text style={{ fontFamily: 'PlusJakartaSans-Medium', fontSize: 12, color: '#DC2626', marginTop: 4 }}>
            Enter a valid 10-character PAN number
          </Text>
        ) : null}
      </View>

      <View style={styles.fieldBox}>
        <Text style={styles.fieldLabel}>AADHAAR NUMBER *</Text>
        <TextInput
          style={styles.textInput}
          placeholder="12-digit Aadhaar number"
          placeholderTextColor="#94A3B8"
          value={aadhaarNumber}
          onChangeText={(t) => {
            setAadhaarNumber(t.replace(/\D/g, ''));
            if (kycError) setKycError('');
          }}
          keyboardType="number-pad"
          maxLength={12}
        />
        {aadhaarNumber.length > 0 && !isAadhaarValid ? (
          <Text style={{ fontFamily: 'PlusJakartaSans-Medium', fontSize: 12, color: '#DC2626', marginTop: 4 }}>
            Enter a valid 12-digit Aadhaar number
          </Text>
        ) : null}
      </View>

      <View style={styles.fieldBox}>
        <Text style={styles.fieldLabel}>EMAIL ADDRESS (OPTIONAL)</Text>
        <TextInput
          style={styles.textInput}
          placeholder="Enter your email address"
          placeholderTextColor="#94A3B8"
          value={email}
          onChangeText={setEmail}
          keyboardType="email-address"
          autoCapitalize="none"
        />
      </View>

      {kycError ? (
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, backgroundColor: '#FEF2F2', borderWidth: 1, borderColor: '#FECACA', borderRadius: 12, padding: 12, marginBottom: 14 }}>
          <Ionicons name="alert-circle" size={18} color="#DC2626" />
          <Text style={{ flex: 1, fontFamily: 'PlusJakartaSans-Medium', fontSize: 12.5, color: '#B91C1C', lineHeight: 18 }}>
            {kycError}
          </Text>
        </View>
      ) : null}

      <TouchableOpacity
        style={[styles.saveBtn, (!isStep1Done || checkingKyc) && styles.btnDisabled]}
        disabled={!isStep1Done || checkingKyc}
        onPress={handleSaveStep1}
        activeOpacity={0.85}
      >
        {checkingKyc ? (
          <ActivityIndicator size="small" color="#FFFFFF" />
        ) : (
          <Text style={styles.saveBtnText}>SAVE & CONTINUE</Text>
        )}
      </TouchableOpacity>
    </KeyboardAwareScrollView>
  );

  // =========================================================================
  // SUB-STEP 2: SHOP DETAILS & LOCATION
  // =========================================================================
  const renderStep2 = () => (
    <KeyboardAwareScrollView
      style={styles.subStepScroll}
      contentContainerStyle={styles.subStepContent}
      showsVerticalScrollIndicator={false}
    >
      {/* Header beside back icon, no description below */}
      <View style={styles.headerRow}>
        <TouchableOpacity
          onPress={() => setActiveStep(null)}
          style={styles.backButton}
          activeOpacity={0.7}
        >
          <Ionicons name="arrow-back" size={22} color="#0F172A" />
        </TouchableOpacity>
        <Text style={styles.headerTitle}>Shop & Location</Text>
      </View>

      {/* Shop Name */}
      <View style={styles.fieldBox}>
        <Text style={styles.fieldLabel}>SHOP / DUKAAN NAME *</Text>
        <TextInput
          style={styles.textInput}
          placeholder="Enter your shop name"
          placeholderTextColor="#94A3B8"
          value={shopName}
          onChangeText={setShopName}
          autoCapitalize="words"
        />
      </View>

      {/* Shop Category (Multi-select Dropdown) */}
      <View style={styles.fieldBox}>
        <Text style={styles.fieldLabel}>SHOP CATEGORY *</Text>
        <TouchableOpacity
          style={styles.categoryDropdownBtn}
          onPress={() => setShowCategoryDropdown((prev) => !prev)}
          activeOpacity={0.8}
        >
          <Text
            style={[
              styles.categoryDropdownText,
              selectedCategories.length === 0 && { color: '#94A3B8' },
            ]}
            numberOfLines={1}
          >
            {selectedCategories.length > 0
              ? selectedCategories
                .map((id) => {
                  const map: Record<string, string> = {
                    vegetables_fruits: 'Vegetable & Fruit Store',
                    meat: 'Meat Shop',
                    dairy: 'Dairy Store',
                    general_store: 'General Store',
                    restaurant: 'Restaurant',
                    medicine: 'Medical Store',
                  };
                  return map[id] || id;
                })
                .join(', ')
              : 'Select a category from menu'}
          </Text>
          <Ionicons
            name={showCategoryDropdown ? 'chevron-up' : 'chevron-down'}
            size={18}
            color="#475569"
          />
        </TouchableOpacity>

        {showCategoryDropdown && (
          <View style={styles.categoryDropdownList}>
            {[
              { id: 'vegetables_fruits', label: 'Vegetable & Fruit Store' },
              { id: 'meat', label: 'Meat Shop' },
              { id: 'dairy', label: 'Dairy Store' },
              { id: 'general_store', label: 'General Store' },
              { id: 'restaurant', label: 'Restaurant' },
              { id: 'medicine', label: 'Medical Store' },
            ].map((item, idx) => {
              const isSelected = selectedCategories.includes(item.id);
              return (
                <TouchableOpacity
                  key={item.id}
                  style={[
                    styles.categoryDropdownItem,
                    idx < 5 && styles.categoryDropdownItemBorder,
                    isSelected && styles.categoryDropdownItemSelected,
                  ]}
                  onPress={() => {
                    setSelectedCategories((prev) => {
                      const next = prev.includes(item.id)
                        ? prev.filter((c) => c !== item.id)
                        : [...prev, item.id];
                      if (item.id === 'medicine' && !next.includes('medicine')) {
                        setDrugLicenseNo('');
                        setPharmacistName('');
                        setDrugLicensePhotoUri(null);
                      }
                      return next;
                    });
                  }}
                  activeOpacity={0.75}
                >
                  <Text
                    style={[
                      styles.categoryDropdownItemText,
                      isSelected && styles.categoryDropdownItemTextSelected,
                    ]}
                  >
                    {item.label}
                  </Text>
                  <Ionicons
                    name={isSelected ? 'checkbox' : 'square-outline'}
                    size={20}
                    color={isSelected ? '#047A36' : '#94A3B8'}
                  />
                </TouchableOpacity>
              );
            })}
          </View>
        )}
      </View>

      {/* Manual Street Address (directly below Shop Category) */}
      <View style={styles.fieldBox}>
        <Text style={styles.fieldLabel}>STREET ADDRESS *</Text>
        <TextInput
          style={[styles.textInput, styles.textArea]}
          placeholder="Street address"
          placeholderTextColor="#94A3B8"
          value={streetAddress}
          onChangeText={setStreetAddress}
          multiline
          numberOfLines={3}
          autoCapitalize="words"
        />
      </View>

      {/* Conditional Medical Store Verification (rendered ONLY when Medical Store is selected) */}
      {hasMedicineCategory && (
        <MedicalComplianceFields
          drugLicenseNo={drugLicenseNo}
          onChangeDrugLicenseNo={setDrugLicenseNo}
          pharmacistName={pharmacistName}
          onChangePharmacistName={setPharmacistName}
          drugLicensePhotoUri={drugLicensePhotoUri}
          onChangeDrugLicensePhotoUri={setDrugLicensePhotoUri}
        />
      )}

      {/* Address with prominent Fetch Button and locked/auto-filled display */}
      <View style={styles.fieldBox}>
        <Text style={styles.fieldLabel}>SHOP COMPLETE ADDRESS *</Text>

        <TouchableOpacity
          style={styles.fetchAddressLargeBtn}
          onPress={handleAutoLocate}
          disabled={locating}
          activeOpacity={0.85}
        >
          {locating ? (
            <ActivityIndicator size="small" color="#FFFFFF" />
          ) : (
            <>
              <Ionicons name="navigate" size={17} color="#FFFFFF" style={{ marginRight: 8 }} />
              <Text style={styles.fetchAddressLargeBtnText}>
                {address ? 'Fetch Address Again' : 'Fetch Current Address'}
              </Text>
            </>
          )}
        </TouchableOpacity>

        <View style={[styles.lockedAddressBox, Boolean(address) && styles.lockedAddressBoxActive]}>
          <TextInput
            style={styles.lockedAddressInput}
            placeholder="Tap Fetch Current Address above or type your complete shop address"
            placeholderTextColor="#94A3B8"
            value={address}
            onChangeText={setAddress}
            editable={!locating}
            multiline
            numberOfLines={3}
          />
        </View>
      </View>

      <TouchableOpacity
        style={[styles.saveBtn, !isStep2Done && styles.btnDisabled]}
        disabled={!isStep2Done}
        onPress={() => setActiveStep(null)}
        activeOpacity={0.85}
      >
        <Text style={styles.saveBtnText}>SAVE & CONTINUE</Text>
      </TouchableOpacity>
    </KeyboardAwareScrollView>
  );

  // =========================================================================
  // SUB-STEP 3: SHOP PHOTO
  // =========================================================================
  const renderStep3 = () => (
    <KeyboardAwareScrollView
      style={styles.subStepScroll}
      contentContainerStyle={styles.subStepContent}
      showsVerticalScrollIndicator={false}
    >
      {/* Header beside back icon, no description below */}
      <View style={styles.headerRow}>
        <TouchableOpacity
          onPress={() => setActiveStep(null)}
          style={styles.backButton}
          activeOpacity={0.7}
        >
          <Ionicons name="arrow-back" size={22} color="#0F172A" />
        </TouchableOpacity>
        <Text style={styles.headerTitle}>Shop Photo</Text>
      </View>

      {shopPhotoUri ? (
        <View style={styles.photoPreviewCard}>
          <Image source={{ uri: shopPhotoUri }} style={styles.previewImage} resizeMode="cover" />
          <View style={styles.previewActionsRow}>
            <TouchableOpacity
              style={styles.retakeBtn}
              onPress={() => handlePickPhoto(true)}
              activeOpacity={0.7}
            >
              <Ionicons name="camera-outline" size={16} color="#0F172A" style={{ marginRight: 6 }} />
              <Text style={styles.retakeBtnText}>Change Photo</Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={styles.removeBtn}
              onPress={() => setShopPhotoUri(null)}
              activeOpacity={0.7}
            >
              <Ionicons name="trash-outline" size={16} color="#EF4444" style={{ marginRight: 4 }} />
              <Text style={styles.removeBtnText}>Remove</Text>
            </TouchableOpacity>
          </View>
        </View>
      ) : (
        <View style={styles.photoUploadPlaceholder}>
          <View style={styles.photoUploadIconCircle}>
            <Ionicons name="camera-outline" size={32} color="#0F172A" />
          </View>
          <Text style={styles.uploadPromptTitle}>Attach Shop Photo</Text>
          <Text style={styles.uploadPromptSub}>Take a photo of your shop or choose from gallery</Text>

          <View style={styles.uploadActionsRow}>
            <TouchableOpacity
              style={styles.uploadBtnPrimary}
              onPress={() => handlePickPhoto(true)}
              activeOpacity={0.8}
            >
              <Ionicons name="camera" size={17} color="#FFFFFF" style={{ marginRight: 6 }} />
              <Text style={styles.uploadBtnPrimaryText}>Take Photo</Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={styles.uploadBtnSecondary}
              onPress={() => handlePickPhoto(false)}
              activeOpacity={0.8}
            >
              <Ionicons name="images-outline" size={17} color="#0F172A" style={{ marginRight: 6 }} />
              <Text style={styles.uploadBtnSecondaryText}>Choose Gallery</Text>
            </TouchableOpacity>
          </View>
        </View>
      )}

      <TouchableOpacity
        style={[styles.saveBtn, !isStep3Done && styles.btnDisabled]}
        disabled={!isStep3Done}
        onPress={() => setActiveStep(null)}
        activeOpacity={0.85}
      >
        <Text style={styles.saveBtnText}>SAVE & CONTINUE</Text>
      </TouchableOpacity>
    </KeyboardAwareScrollView>
  );

  // =========================================================================
  // SUB-STEP 4: PAYOUT & BANK ACCOUNT (3-Field Bank Form + Verification)
  // =========================================================================
  const renderStep4 = () => (
    <KeyboardAwareScrollView
      style={styles.subStepScroll}
      contentContainerStyle={styles.subStepContent}
      showsVerticalScrollIndicator={false}
    >
      <View style={styles.headerRow}>
        <TouchableOpacity
          onPress={() => setActiveStep(null)}
          style={styles.backButton}
          activeOpacity={0.7}
        >
          <Ionicons name="arrow-back" size={22} color="#0F172A" />
        </TouchableOpacity>
        <Text style={styles.headerTitle}>Payout & Bank Account</Text>
      </View>

      <BankAccountFields
        ownerName={ownerName}
        phone={phone}
        accountNumber={accountNumber}
        onChangeAccountNumber={setAccountNumber}
        confirmAccountNumber={confirmAccountNumber}
        onChangeConfirmAccountNumber={setConfirmAccountNumber}
        ifscCode={ifscCode}
        onChangeIfscCode={setIfscCode}
        verifiedBank={verifiedBank}
        onVerifiedBankChange={setVerifiedBank}
      />

      <TouchableOpacity
        style={[styles.saveBtn, !isStep4Done && styles.btnDisabled]}
        disabled={!isStep4Done}
        onPress={() => setActiveStep(null)}
        activeOpacity={0.85}
      >
        <Text style={styles.saveBtnText}>CONFIRM & SAVE BANK ACCOUNT</Text>
      </TouchableOpacity>
    </KeyboardAwareScrollView>
  );

  // =========================================================================
  // COLLECTIVE HUB (MAIN SCREEN)
  // =========================================================================
  const checklistCards = [
    {
      id: 1,
      title: 'Owner Profile',
      sub: isStep1Done ? `${ownerName} • PAN: ${panNumber}` : 'Name, PAN Card & Aadhaar KYC',
      icon: 'person-outline',
      isDone: isStep1Done,
    },
    {
      id: 2,
      title: 'Shop & Location',
      sub: isStep2Done
        ? hasMedicineCategory
          ? `${shopName} • DL: ${drugLicenseNo.trim()}`
          : `${shopName} • ${address.slice(0, 24)}...`
        : hasMedicineCategory
          ? 'Shop details, Drug License & address'
          : 'Shop name & pickup address',
      icon: 'storefront-outline',
      isDone: isStep2Done,
    },
    {
      id: 3,
      title: 'Shop Photo',
      sub: isStep3Done ? 'Photo attached' : 'Shop counter or front photo',
      icon: 'camera-outline',
      isDone: isStep3Done,
    },
    {
      id: 4,
      title: 'Payout & Bank Account',
      sub: isStep4Done
        ? `${verifiedBank?.bankName} •••• ${verifiedBank?.accountNumber.slice(-4)}`
        : 'Verify bank account for daily payouts',
      icon: 'wallet-outline',
      isDone: isStep4Done,
    },
  ];

  return (
    <SafeAreaView style={styles.container} edges={['top', 'left', 'right', 'bottom']}>
      <StatusBar style="dark" />

      {activeStep === 1 && renderStep1()}
      {activeStep === 2 && renderStep2()}
      {activeStep === 3 && renderStep3()}
      {activeStep === 4 && renderStep4()}

      {activeStep === null && (
        <KeyboardAvoidingView
          style={{ flex: 1 }}
          behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        >
          <ScrollView
            style={styles.hubScroll}
            contentContainerStyle={styles.hubContent}
            showsVerticalScrollIndicator={false}
          >
            {/* Top Bar with subtle Close App button */}
            <View style={styles.topBar}>
              <View style={{ flex: 1, marginRight: 12 }}>
                <Text style={styles.hubTitle}>Dukaan Onboarding</Text>
                <Text style={styles.hubSubtitle}>
                  Set up your dukaan to start selling
                </Text>
              </View>

              <TouchableOpacity
                onPress={() => setIsLogoutModalOpen(true)}
                style={styles.exitBtn}
                activeOpacity={0.7}
                hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
              >
                <Ionicons name="log-out-outline" size={20} color="#0F172A" />
              </TouchableOpacity>
            </View>

            {/* Progress Tracker Card */}
            <View style={styles.progressCard}>
              <View style={styles.progressTextRow}>
                <Text style={styles.progressLabel}>PROGRESS</Text>
                <Text style={styles.progressFraction}>{completedCount} of 4 Completed</Text>
              </View>
              <View style={styles.progressBarTrack}>
                <View style={[styles.progressBarFill, { width: `${progressPercent}%` }]} />
              </View>
            </View>

            {/* 4 Checklist Cards */}
            <View style={styles.cardsContainer}>
              {checklistCards.map((card) => (
                <TouchableOpacity
                  key={card.id}
                  style={[styles.card, card.isDone && styles.cardDone]}
                  activeOpacity={0.75}
                  onPress={() => setActiveStep(card.id)}
                >
                  <View style={[styles.cardIconBox, card.isDone && styles.cardIconBoxDone]}>
                    <Ionicons
                      name={card.icon as any}
                      size={22}
                      color="#0F172A"
                    />
                  </View>

                  <View style={styles.cardTextBox}>
                    <Text style={styles.cardTitle}>{card.title}</Text>
                    <Text style={styles.cardSub} numberOfLines={1}>
                      {card.sub}
                    </Text>
                  </View>

                  {card.isDone ? (
                    <View style={styles.checkCircle}>
                      <Ionicons name="checkmark-sharp" size={15} color="#FFFFFF" />
                    </View>
                  ) : (
                    <View style={styles.pendingCircle}>
                      <Ionicons name="chevron-forward" size={15} color="#94A3B8" />
                    </View>
                  )}
                </TouchableOpacity>
              ))}
            </View>

            {/* Bottom Submit CTA */}
            <View style={styles.bottomCtaBox}>
              <TouchableOpacity
                style={[styles.submitBtn, !isAllComplete && styles.submitBtnDisabled]}
                disabled={!isAllComplete || submitting}
                activeOpacity={0.85}
                onPress={handleFinalSubmit}
              >
                {submitting ? (
                  <ActivityIndicator size="small" color="#FFFFFF" />
                ) : (
                  <Text style={styles.submitBtnText}>SUBMIT & OPEN DUKAAN</Text>
                )}
              </TouchableOpacity>
              {!isAllComplete && (
                <Text style={styles.submitHint}>
                  Fill all 4 steps above to activate your shop
                </Text>
              )}
            </View>
          </ScrollView>
        </KeyboardAvoidingView>
      )}

      {/* In-UI Logout Confirmation Modal */}
      <Modal
        visible={isLogoutModalOpen}
        transparent
        animationType="fade"
        statusBarTranslucent
        onRequestClose={() => setIsLogoutModalOpen(false)}
      >
        <View style={styles.logoutOverlay}>
          <View style={styles.logoutCard}>
            <View style={styles.logoutIconCircle}>
              <Ionicons name="log-out-outline" size={24} color="#DC2626" />
            </View>
            <Text style={styles.logoutTitle}>Log out of DusMint?</Text>
            <Text style={styles.logoutSubtitle}>
              You can log back in anytime with your mobile number to continue setting up your dukaan.
            </Text>
            <View style={styles.logoutBtnRow}>
              <TouchableOpacity
                style={styles.logoutCancelBtn}
                onPress={() => setIsLogoutModalOpen(false)}
                activeOpacity={0.8}
              >
                <Text style={styles.logoutCancelText}>Cancel</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={styles.logoutConfirmBtn}
                onPress={() => {
                  setIsLogoutModalOpen(false);
                  logout();
                  navigation.reset({ index: 0, routes: [{ name: 'VendorLogin' }] });
                }}
                activeOpacity={0.85}
              >
                <Text style={styles.logoutConfirmText}>Log Out</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>

      {/* In-UI Back Press / Close App Confirmation Modal */}
      <Modal
        visible={isExitModalOpen}
        transparent
        animationType="fade"
        statusBarTranslucent
        onRequestClose={() => setIsExitModalOpen(false)}
      >
        <View style={styles.logoutOverlay}>
          <View style={styles.logoutCard}>
            <View style={styles.logoutIconCircle}>
              <Ionicons name="exit-outline" size={24} color="#DC2626" />
            </View>
            <Text style={styles.logoutTitle}>Close DusMint?</Text>
            <Text style={styles.logoutSubtitle}>
              Your onboarding progress is saved. You can continue anytime.
            </Text>
            <View style={styles.logoutBtnRow}>
              <TouchableOpacity
                style={styles.logoutCancelBtn}
                onPress={() => setIsExitModalOpen(false)}
                activeOpacity={0.8}
              >
                <Text style={styles.logoutCancelText}>Cancel</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={styles.logoutConfirmBtn}
                onPress={() => {
                  setIsExitModalOpen(false);
                  BackHandler.exitApp();
                }}
                activeOpacity={0.85}
              >
                <Text style={styles.logoutConfirmText}>Close App</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>

      {/* In-UI Dukaan Activated Success Modal */}
      <Modal
        visible={isActivatedModalOpen}
        transparent
        animationType="fade"
        statusBarTranslucent
        onRequestClose={() => {
          setIsActivatedModalOpen(false);
          navigation.reset({ index: 0, routes: [{ name: 'Tabs' }] });
        }}
      >
        <View style={styles.logoutOverlay}>
          <View style={styles.logoutCard}>
            <View style={styles.activatedIconCircle}>
              <Ionicons name="checkmark-circle" size={30} color="#047A36" />
            </View>
            <Text style={styles.logoutTitle}>Dukaan Activated!</Text>
            <Text style={styles.logoutSubtitle}>
              Your shop has been onboarded successfully. You are now live on DusMint.
            </Text>
            <TouchableOpacity
              style={styles.activatedConfirmBtn}
              onPress={() => {
                setIsActivatedModalOpen(false);
                navigation.reset({ index: 0, routes: [{ name: 'Tabs' }] });
              }}
              activeOpacity={0.85}
            >
              <Text style={styles.logoutConfirmText}>Enter Dukaan</Text>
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
  hubScroll: {
    flex: 1,
  },
  hubContent: {
    paddingHorizontal: 24,
    paddingTop: 16,
    paddingBottom: 40,
  },
  topBar: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 24,
  },
  hubTitle: {
    fontSize: 24,
    fontFamily: 'PlusJakartaSans-Medium',
    color: '#0F172A',
    letterSpacing: -0.5,
  },
  hubSubtitle: {
    fontSize: 15,
    color: '#334155',
    fontFamily: 'PlusJakartaSans-Medium',
    marginTop: 4,
  },
  exitBtn: {
    width: 44,
    height: 44,
    borderRadius: 14,
    backgroundColor: '#F8FAFC',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    justifyContent: 'center',
    alignItems: 'center',
  },
  logoutOverlay: {
    flex: 1,
    backgroundColor: 'rgba(15, 23, 42, 0.5)',
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: 24,
  },
  logoutCard: {
    width: '100%',
    maxWidth: 360,
    backgroundColor: '#FFFFFF',
    borderRadius: 20,
    padding: 24,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  logoutIconCircle: {
    width: 52,
    height: 52,
    borderRadius: 26,
    backgroundColor: '#FEF2F2',
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: 14,
  },
  logoutTitle: {
    fontSize: 18,
    fontFamily: 'PlusJakartaSans-Medium',
    color: '#0F172A',
    marginBottom: 6,
    textAlign: 'center',
  },
  logoutSubtitle: {
    fontSize: 14,
    color: '#64748B',
    textAlign: 'center',
    lineHeight: 20,
    marginBottom: 22,
  },
  logoutBtnRow: {
    flexDirection: 'row',
    gap: 12,
    width: '100%',
  },
  logoutCancelBtn: {
    flex: 1,
    paddingVertical: 13,
    borderRadius: 12,
    backgroundColor: '#F8FAFC',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    alignItems: 'center',
    justifyContent: 'center',
  },
  logoutCancelText: {
    fontSize: 15,
    lineHeight: 19,
    includeFontPadding: false,
    textAlignVertical: 'center',
    fontFamily: 'PlusJakartaSans-Medium',
    color: '#0F172A',
  },
  logoutConfirmBtn: {
    flex: 1,
    paddingVertical: 13,
    borderRadius: 12,
    backgroundColor: '#DC2626',
    alignItems: 'center',
    justifyContent: 'center',
  },
  logoutConfirmText: {
    fontSize: 15,
    lineHeight: 19,
    includeFontPadding: false,
    textAlignVertical: 'center',
    fontFamily: 'PlusJakartaSans-Medium',
    color: '#FFFFFF',
  },
  activatedIconCircle: {
    width: 56,
    height: 56,
    borderRadius: 28,
    backgroundColor: '#ECFDF5',
    borderWidth: 1.5,
    borderColor: '#BBF7D0',
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: 14,
  },
  activatedConfirmBtn: {
    width: '100%',
    paddingVertical: 14,
    borderRadius: 12,
    backgroundColor: '#047A36',
    alignItems: 'center',
  },
  progressCard: {
    backgroundColor: '#F8FAFC',
    borderRadius: 16,
    padding: 16,
    marginBottom: 20,
    borderWidth: 1.5,
    borderColor: '#E2E8F0',
  },
  progressTextRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 10,
  },
  progressLabel: {
    fontSize: 13,
    fontFamily: 'PlusJakartaSans-Medium',
    color: '#334155',
    letterSpacing: 0.5,
  },
  progressFraction: {
    fontFamily: 'PlusJakartaSans-Medium',
    fontSize: 16,
    color: '#047A36',
  },
  progressBarTrack: {
    height: 6,
    backgroundColor: '#E2E8F0',
    borderRadius: 3,
    overflow: 'hidden',
  },
  progressBarFill: {
    height: '100%',
    backgroundColor: '#047A36',
    borderRadius: 3,
  },
  cardsContainer: {
    gap: 12,
    marginBottom: 28,
  },
  card: {
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    padding: 16,
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 1.5,
    borderColor: '#E2E8F0',
  },
  cardDone: {
    borderColor: '#A7F3D0',
    backgroundColor: '#FBFDFB',
  },
  cardIconBox: {
    width: 44,
    height: 44,
    borderRadius: 14,
    backgroundColor: '#ECFDF5',
    borderWidth: 1,
    borderColor: '#A7F3D0',
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: 14,
  },
  cardIconBoxDone: {
    backgroundColor: '#DCFCE7',
    borderColor: '#86EFAC',
  },
  cardTextBox: {
    flex: 1,
  },
  cardTitle: {
    fontFamily: 'PlusJakartaSans-Medium',
    fontSize: 16.5,
    color: '#0F172A',
    marginBottom: 3,
  },
  cardSub: {
    fontSize: 14,
    color: '#334155',
    fontFamily: 'PlusJakartaSans-Medium',
  },
  checkCircle: {
    width: 26,
    height: 26,
    borderRadius: 13,
    backgroundColor: '#047A36',
    justifyContent: 'center',
    alignItems: 'center',
  },
  pendingCircle: {
    width: 26,
    height: 26,
    borderRadius: 13,
    backgroundColor: '#F8FAFC',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    justifyContent: 'center',
    alignItems: 'center',
  },
  bottomCtaBox: {
    alignItems: 'center',
  },
  submitBtn: {
    backgroundColor: '#047A36',
    width: '100%',
    paddingVertical: 16,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
  },
  submitBtnDisabled: {
    backgroundColor: '#E2E8F0',
  },
  submitBtnText: {
    color: '#FFFFFF',
    fontSize: 16.5,
    lineHeight: 20,
    includeFontPadding: false,
    textAlignVertical: 'center',
    fontFamily: 'PlusJakartaSans-Medium',
    letterSpacing: 0.5,
  },
  submitHint: {
    fontSize: 13,
    color: '#64748B',
    marginTop: 10,
    fontFamily: 'PlusJakartaSans-Medium',
  },

  // Sub-step layout styles
  subStepScroll: {
    flex: 1,
    backgroundColor: '#FFFFFF',
  },
  subStepContent: {
    paddingHorizontal: 24,
    paddingTop: 16,
    paddingBottom: 40,
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 28,
    gap: 14,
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
  },
  headerTitle: {
    fontSize: 20,
    fontFamily: 'PlusJakartaSans-Medium',
    color: '#0F172A',
    letterSpacing: -0.4,
  },
  fieldBox: {
    marginBottom: 20,
  },
  fieldLabel: {
    fontSize: 13,
    fontFamily: 'PlusJakartaSans-Medium',
    color: '#334155',
    marginBottom: 8,
    letterSpacing: 0.5,
  },
  textInput: {
    backgroundColor: '#F8FAFC',
    borderWidth: 1.5,
    borderColor: '#E2E8F0',
    borderRadius: 14,
    paddingHorizontal: 16,
    paddingVertical: 14,
    fontSize: 16,
    color: '#0F172A',
    fontFamily: 'PlusJakartaSans-Medium',
  },
  textArea: {
    height: 88,
    textAlignVertical: 'top',
  },
  fetchAddressLargeBtn: {
    backgroundColor: '#047A36',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 14,
    borderRadius: 14,
    marginBottom: 12,
  },
  fetchAddressLargeBtnText: {
    color: '#FFFFFF',
    fontSize: 16,
    lineHeight: 20,
    includeFontPadding: false,
    textAlignVertical: 'center',
    fontFamily: 'PlusJakartaSans-Medium',
    letterSpacing: 0.3,
  },
  lockedAddressBox: {
    backgroundColor: '#F8FAFC',
    borderWidth: 1.5,
    borderColor: '#E2E8F0',
    borderRadius: 14,
    paddingHorizontal: 16,
    paddingVertical: 14,
    minHeight: 88,
  },
  lockedAddressBoxActive: {
    borderColor: '#A7F3D0',
    backgroundColor: '#ECFDF5',
  },
  lockedAddressInput: {
    fontSize: 16,
    color: '#0F172A',
    fontFamily: 'PlusJakartaSans-Medium',
    lineHeight: 22,
    padding: 0,
  },
  lockedFieldRow: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#ECFDF5',
    borderWidth: 1,
    borderColor: '#A7F3D0',
    borderRadius: 14,
    paddingHorizontal: 16,
    paddingVertical: 14,
  },
  lockedPhoneText: {
    fontFamily: 'PlusJakartaSans-Medium',
    fontSize: 20,
    lineHeight: 24,
    includeFontPadding: false,
    textAlignVertical: 'center',
    color: '#047A36',
    flex: 1,
  },
  verifiedTag: {
    backgroundColor: '#DCFCE7',
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 6,
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },
  verifiedTagText: {
    fontSize: 11,
    lineHeight: 14,
    includeFontPadding: false,
    textAlignVertical: 'center',
    fontFamily: 'PlusJakartaSans-Medium',
    color: '#15803D',
  },
  photoPreviewCard: {
    borderRadius: 16,
    overflow: 'hidden',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    marginBottom: 20,
  },
  previewImage: {
    width: '100%',
    height: 190,
  },
  previewActionsRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    padding: 12,
    backgroundColor: '#FFFFFF',
  },
  retakeBtn: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  retakeBtnText: {
    fontSize: 13,
    lineHeight: 16,
    includeFontPadding: false,
    textAlignVertical: 'center',
    fontFamily: 'PlusJakartaSans-Medium',
    color: '#047A36',
  },
  removeBtn: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  removeBtnText: {
    fontSize: 13,
    lineHeight: 16,
    includeFontPadding: false,
    textAlignVertical: 'center',
    fontFamily: 'PlusJakartaSans-Medium',
    color: '#EF4444',
  },
  photoUploadPlaceholder: {
    backgroundColor: '#F8FAFC',
    borderWidth: 1.5,
    borderStyle: 'dashed',
    borderColor: '#CBD5E1',
    borderRadius: 16,
    padding: 24,
    alignItems: 'center',
    marginBottom: 20,
  },
  photoUploadIconCircle: {
    width: 56,
    height: 56,
    borderRadius: 28,
    backgroundColor: '#ECFDF5',
    borderWidth: 1,
    borderColor: '#A7F3D0',
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: 10,
  },
  uploadPromptTitle: {
    fontSize: 15,
    fontFamily: 'PlusJakartaSans-Medium',
    color: '#0F172A',
    marginBottom: 4,
  },
  uploadPromptSub: {
    fontSize: 13,
    color: '#64748B',
    textAlign: 'center',
    marginBottom: 16,
  },
  uploadActionsRow: {
    flexDirection: 'row',
    gap: 12,
  },
  uploadBtnPrimary: {
    backgroundColor: '#047A36',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 16,
    paddingVertical: 10,
    borderRadius: 10,
  },
  uploadBtnPrimaryText: {
    color: '#FFFFFF',
    fontSize: 13,
    lineHeight: 16,
    includeFontPadding: false,
    textAlignVertical: 'center',
    fontFamily: 'PlusJakartaSans-Medium',
  },
  uploadBtnSecondary: {
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#CBD5E1',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 16,
    paddingVertical: 10,
    borderRadius: 10,
  },
  uploadBtnSecondaryText: {
    color: '#0F172A',
    fontSize: 13,
    lineHeight: 16,
    includeFontPadding: false,
    textAlignVertical: 'center',
    fontFamily: 'PlusJakartaSans-Medium',
  },
  saveBtn: {
    backgroundColor: '#047A36',
    paddingVertical: 15,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 8,
    marginBottom: 30,
  },
  saveBtnText: {
    color: '#FFFFFF',
    fontSize: 16,
    lineHeight: 20,
    includeFontPadding: false,
    textAlignVertical: 'center',
    fontFamily: 'PlusJakartaSans-Medium',
    letterSpacing: 0.5,
  },
  btnDisabled: {
    backgroundColor: '#E2E8F0',
  },
  categoryDropdownBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: '#F8FAFC',
    borderWidth: 1.5,
    borderColor: '#E2E8F0',
    borderRadius: 14,
    paddingHorizontal: 14,
    minHeight: 50,
    paddingVertical: 10,
  },
  categoryDropdownText: {
    flex: 1,
    fontFamily: 'PlusJakartaSans-Medium',
    fontSize: 14.5,
    lineHeight: 19,
    includeFontPadding: false,
    textAlignVertical: 'center',
    color: '#0F172A',
    marginRight: 8,
  },
  categoryDropdownList: {
    marginTop: 6,
    backgroundColor: '#FFFFFF',
    borderWidth: 1.5,
    borderColor: '#BBF7D0',
    borderRadius: 14,
    overflow: 'hidden',
    elevation: 4,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 3 },
    shadowOpacity: 0.08,
    shadowRadius: 8,
  },
  categoryDropdownItem: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 14,
    paddingVertical: 12,
  },
  categoryDropdownItemBorder: {
    borderBottomWidth: 1,
    borderBottomColor: '#F1F5F9',
  },
  categoryDropdownItemSelected: {
    backgroundColor: '#F0FDF4',
  },
  categoryDropdownItemText: {
    fontFamily: 'PlusJakartaSans-Medium',
    fontSize: 14,
    color: '#334155',
  },
  categoryDropdownItemTextSelected: {
    fontFamily: 'PlusJakartaSans-SemiBold',
    color: '#047A36',
  },
});
