import React from 'react';
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  Image,
  StyleSheet,
  Alert,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';

// Safe dynamic loader in case an older native binary lacks native image picker bindings
let ImagePicker: any = null;
try {
  ImagePicker = require('expo-image-picker');
} catch {}

/** Returns true if a category string or array includes 'medicine'. */
export function categoryIncludesMedicine(categories?: string | string[] | null): boolean {
  if (!categories) return false;
  const list = Array.isArray(categories)
    ? categories
    : String(categories).split(',');
  return list.some((c) => c.trim().toLowerCase() === 'medicine');
}

interface MedicalComplianceFieldsProps {
  drugLicenseNo: string;
  onChangeDrugLicenseNo: (val: string) => void;
  pharmacistName: string;
  onChangePharmacistName: (val: string) => void;
  drugLicensePhotoUri: string | null;
  onChangeDrugLicensePhotoUri: (val: string | null) => void;
}

/**
 * Conditional pharmacy compliance section shown only when a vendor selects 'medicine' (Medical Store).
 */
export const MedicalComplianceFields: React.FC<MedicalComplianceFieldsProps> = ({
  drugLicenseNo,
  onChangeDrugLicenseNo,
  pharmacistName,
  onChangePharmacistName,
  drugLicensePhotoUri,
  onChangeDrugLicensePhotoUri,
}) => {
  const handlePickLicensePhoto = async (fromCamera: boolean) => {
    if (!ImagePicker || !ImagePicker.launchImageLibraryAsync) {
      Alert.alert(
        'Camera / Gallery Unavailable',
        'Please rebuild the app binary to attach your Drug License photo.'
      );
      return;
    }

    try {
      const options: any = {
        mediaTypes: ['images'],
        allowsEditing: true,
        aspect: [4, 3],
        quality: 0.45,
        base64: true,
      };

      let result;
      if (fromCamera) {
        const { status } = await ImagePicker.requestCameraPermissionsAsync();
        if (status !== 'granted') {
          Alert.alert('Camera Permission', 'Please allow camera access to capture your Drug License.');
          return;
        }
        result = await ImagePicker.launchCameraAsync(options);
      } else {
        const { status } = await ImagePicker.requestMediaLibraryPermissionsAsync();
        if (status !== 'granted') {
          Alert.alert('Gallery Permission', 'Please allow gallery access to select your Drug License.');
          return;
        }
        result = await ImagePicker.launchImageLibraryAsync(options);
      }

      if (!result.canceled && result.assets && result.assets.length > 0) {
        const asset = result.assets[0];
        const pickedUri = asset.base64
          ? `data:${asset.mimeType || 'image/jpeg'};base64,${asset.base64}`
          : asset.uri;
        onChangeDrugLicensePhotoUri(pickedUri);
      }
    } catch {
      Alert.alert('Photo Error', 'Could not open camera or gallery.');
    }
  };

  return (
    <View style={styles.card}>
      <View style={styles.headerRow}>
        <View style={styles.badgeIcon}>
          <Ionicons name="medkit-outline" size={16} color="#0F766E" />
        </View>
        <View style={{ flex: 1 }}>
          <Text style={styles.sectionTitle}>Medical Store Compliance</Text>
          <Text style={styles.sectionSub}>
            Required to verify your pharmacy before Medicine & Rx orders launch
          </Text>
        </View>
      </View>

      <View style={styles.fieldGroup}>
        <Text style={styles.fieldLabel}>DRUG LICENSE NO. (FORM 20 / 21) *</Text>
        <TextInput
          style={styles.input}
          placeholder="Enter Drug License number"
          placeholderTextColor="#94A3B8"
          value={drugLicenseNo}
          onChangeText={onChangeDrugLicenseNo}
          autoCapitalize="characters"
        />
      </View>

      <View style={styles.fieldGroup}>
        <Text style={styles.fieldLabel}>REGISTERED PHARMACIST NAME *</Text>
        <TextInput
          style={styles.input}
          placeholder="Enter licensed pharmacist full name"
          placeholderTextColor="#94A3B8"
          value={pharmacistName}
          onChangeText={onChangePharmacistName}
          autoCapitalize="words"
        />
      </View>

      <View style={[styles.fieldGroup, { marginBottom: 0 }]}>
        <Text style={styles.fieldLabel}>DRUG LICENSE PHOTO (RECOMMENDED)</Text>
        {drugLicensePhotoUri ? (
          <View style={styles.photoPreviewBox}>
            <Image
              source={{ uri: drugLicensePhotoUri }}
              style={styles.previewImage}
              resizeMode="cover"
            />
            <View style={styles.previewActions}>
              <TouchableOpacity
                style={styles.actionPill}
                onPress={() => handlePickLicensePhoto(false)}
                activeOpacity={0.8}
              >
                <Ionicons name="images-outline" size={14} color="#0F766E" />
                <Text style={styles.actionPillText}>Change</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[styles.actionPill, styles.removePill]}
                onPress={() => onChangeDrugLicensePhotoUri(null)}
                activeOpacity={0.8}
              >
                <Ionicons name="trash-outline" size={14} color="#DC2626" />
                <Text style={styles.removePillText}>Remove</Text>
              </TouchableOpacity>
            </View>
          </View>
        ) : (
          <View style={styles.uploadRow}>
            <TouchableOpacity
              style={styles.uploadPrimaryBtn}
              onPress={() => handlePickLicensePhoto(true)}
              activeOpacity={0.8}
            >
              <Ionicons name="camera-outline" size={16} color="#FFFFFF" />
              <Text style={styles.uploadPrimaryText}>Take Photo</Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={styles.uploadSecondaryBtn}
              onPress={() => handlePickLicensePhoto(false)}
              activeOpacity={0.8}
            >
              <Ionicons name="images-outline" size={16} color="#0F172A" />
              <Text style={styles.uploadSecondaryText}>Gallery</Text>
            </TouchableOpacity>
          </View>
        )}
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  card: {
    backgroundColor: '#F0FDFA',
    borderWidth: 1.5,
    borderColor: '#99F6E4',
    borderRadius: 16,
    padding: 14,
    marginBottom: 20,
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    marginBottom: 14,
  },
  badgeIcon: {
    width: 34,
    height: 34,
    borderRadius: 10,
    backgroundColor: '#CCFBF1',
    alignItems: 'center',
    justifyContent: 'center',
  },
  sectionTitle: {
    fontSize: 14.5,
    fontFamily: 'PlusJakartaSans-SemiBold',
    color: '#0F172A',
  },
  sectionSub: {
    fontSize: 12,
    fontFamily: 'PlusJakartaSans-Medium',
    color: '#0F766E',
    marginTop: 1,
  },
  fieldGroup: {
    marginBottom: 14,
  },
  fieldLabel: {
    fontSize: 12,
    fontFamily: 'PlusJakartaSans-Medium',
    color: '#334155',
    marginBottom: 6,
    letterSpacing: 0.4,
  },
  input: {
    backgroundColor: '#FFFFFF',
    borderWidth: 1.5,
    borderColor: '#CBD5E1',
    borderRadius: 12,
    paddingHorizontal: 14,
    paddingVertical: 12,
    fontSize: 15,
    color: '#0F172A',
    fontFamily: 'PlusJakartaSans-Medium',
  },
  uploadRow: {
    flexDirection: 'row',
    gap: 10,
  },
  uploadPrimaryBtn: {
    flex: 1,
    backgroundColor: '#0F766E',
    borderRadius: 12,
    paddingVertical: 11,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
  },
  uploadPrimaryText: {
    color: '#FFFFFF',
    fontSize: 13.5,
    lineHeight: 17,
    includeFontPadding: false,
    textAlignVertical: 'center',
    fontFamily: 'PlusJakartaSans-Medium',
  },
  uploadSecondaryBtn: {
    flex: 1,
    backgroundColor: '#FFFFFF',
    borderWidth: 1.5,
    borderColor: '#CBD5E1',
    borderRadius: 12,
    paddingVertical: 11,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
  },
  uploadSecondaryText: {
    color: '#0F172A',
    fontSize: 13.5,
    lineHeight: 17,
    includeFontPadding: false,
    textAlignVertical: 'center',
    fontFamily: 'PlusJakartaSans-Medium',
  },
  photoPreviewBox: {
    backgroundColor: '#FFFFFF',
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#CBD5E1',
    overflow: 'hidden',
  },
  previewImage: {
    width: '100%',
    height: 140,
  },
  previewActions: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    padding: 10,
  },
  actionPill: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 5,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 8,
    backgroundColor: '#F0FDFA',
    flexShrink: 0,
  },
  actionPillText: {
    fontSize: 12.5,
    lineHeight: 16,
    includeFontPadding: false,
    textAlignVertical: 'center',
    fontFamily: 'PlusJakartaSans-Medium',
    color: '#0F766E',
  },
  removePill: {
    backgroundColor: '#FEF2F2',
  },
  removePillText: {
    fontSize: 12.5,
    lineHeight: 16,
    includeFontPadding: false,
    textAlignVertical: 'center',
    fontFamily: 'PlusJakartaSans-Medium',
    color: '#DC2626',
  },
});
