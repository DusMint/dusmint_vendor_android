import React, { useState, useEffect } from 'react';
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  ActivityIndicator,
  StyleSheet,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { dusmintApi } from '../api-client/client';

export interface BankVerificationResult {
  accountNumber: string;
  ifscCode: string;
  bankName: string;
  branchName: string;
  accountHolderName: string;
  verified: boolean;
  method?: string;
  razorpayContactId?: string | null;
  razorpayFundAccountId?: string | null;
  sharedBankWarning?: boolean;
  sharedBankMessage?: string;
}

interface Props {
  ownerName?: string;
  phone?: string;
  vendorId?: string;
  accountNumber: string;
  onChangeAccountNumber: (val: string) => void;
  confirmAccountNumber: string;
  onChangeConfirmAccountNumber: (val: string) => void;
  ifscCode: string;
  onChangeIfscCode: (val: string) => void;
  verifiedBank: BankVerificationResult | null;
  onVerifiedBankChange: (result: BankVerificationResult | null) => void;
}

export const PAN_REGEX = /^[A-Z]{5}[0-9]{4}[A-Z]$/;
export const AADHAAR_REGEX = /^[2-9][0-9]{11}$/;
export const ACCOUNT_REGEX = /^[0-9]{9,18}$/;
export const IFSC_REGEX = /^[A-Z]{4}0[A-Z0-9]{6}$/;

export function validatePanNumber(pan: string): boolean {
  return PAN_REGEX.test(pan.trim().toUpperCase());
}

export function validateAadhaarNumber(aadhaar: string): boolean {
  const clean = aadhaar.replace(/\D/g, '');
  if (!AADHAAR_REGEX.test(clean)) return false;
  if (/^(\d)\1{11}$/.test(clean)) return false;
  return true;
}

export const BankAccountFields: React.FC<Props> = ({
  ownerName,
  phone,
  vendorId,
  accountNumber,
  onChangeAccountNumber,
  confirmAccountNumber,
  onChangeConfirmAccountNumber,
  ifscCode,
  onChangeIfscCode,
  verifiedBank,
  onVerifiedBankChange,
}) => {
  const [hideAccount, setHideAccount] = useState(false);
  const [ifscLoading, setIfscLoading] = useState(false);
  const [ifscInfo, setIfscInfo] = useState<{ bank: string; branch: string } | null>(null);
  const [ifscError, setIfscError] = useState('');
  const [verifying, setVerifying] = useState(false);
  const [verifyError, setVerifyError] = useState('');

  const cleanAc = accountNumber.replace(/\D/g, '');
  const cleanConfirmAc = confirmAccountNumber.replace(/\D/g, '');
  const cleanIfsc = ifscCode.toUpperCase().replace(/[^A-Z0-9]/g, '');

  const acValid = ACCOUNT_REGEX.test(cleanAc) && !/^(\d)\1+$/.test(cleanAc);
  const acMatches = acValid && cleanAc === cleanConfirmAc;
  const ifscValid = IFSC_REGEX.test(cleanIfsc);

  // Auto-lookup bank and branch name as soon as a valid 11-char IFSC is entered
  useEffect(() => {
    if (!ifscValid) {
      setIfscInfo(null);
      setIfscError('');
      return;
    }

    let cancelled = false;
    setIfscLoading(true);
    setIfscError('');
    dusmintApi
      .lookupIfsc(cleanIfsc)
      .then((res) => {
        if (cancelled) return;
        if (res?.valid && res.bank) {
          setIfscInfo({ bank: res.bank, branch: res.branch || '' });
          setIfscError('');
        } else {
          setIfscInfo(null);
          setIfscError('IFSC not found. Please check carefully.');
        }
      })
      .catch(() => {
        if (cancelled) return;
        setIfscInfo(null);
        setIfscError('Could not verify IFSC code.');
      })
      .finally(() => {
        if (!cancelled) setIfscLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [cleanIfsc, ifscValid]);

  const handleRunVerify = async () => {
    setVerifyError('');
    if (!acValid) {
      setVerifyError('Enter a valid bank account number (9 to 18 digits).');
      return;
    }
    if (!acMatches) {
      setVerifyError('Account number and Confirm account number do not match.');
      return;
    }
    if (!ifscValid) {
      setVerifyError('Enter a valid 11-character IFSC code.');
      return;
    }

    setVerifying(true);
    try {
      const res = await dusmintApi.verifyVendorBankAccount({
        vendorId,
        ownerName: ownerName || 'Shop Owner',
        phone,
        accountNumber: cleanAc,
        confirmAccountNumber: cleanConfirmAc,
        ifscCode: cleanIfsc,
      });
      if (res?.success) {
        onVerifiedBankChange({
          accountNumber: cleanAc,
          ifscCode: res.ifscCode || cleanIfsc,
          bankName: res.bankName || ifscInfo?.bank || 'Bank',
          branchName: res.branchName || ifscInfo?.branch || '',
          accountHolderName: res.registeredName || (ownerName || 'Shop Owner').toUpperCase(),
          verified: true,
          method: res.method,
          razorpayContactId: res.razorpayContactId,
          razorpayFundAccountId: res.razorpayFundAccountId,
          sharedBankWarning: Boolean(res.sharedBankWarning),
          sharedBankMessage: res.sharedBankMessage,
        });
      } else {
        setVerifyError('Bank account check did not succeed. Please double-check details.');
      }
    } catch (err: any) {
      setVerifyError(
        err?.response?.data?.message || err?.message || 'Bank verification failed. Please retry.'
      );
    } finally {
      setVerifying(false);
    }
  };

  return (
    <View>
      {/* 1. Account Number */}
      <View style={styles.fieldBox}>
        <Text style={styles.fieldLabel}>BANK ACCOUNT NUMBER *</Text>
        <View style={styles.inputWrap}>
          <TextInput
            style={styles.input}
            placeholder="Enter account number (9–18 digits)"
            placeholderTextColor="#94A3B8"
            keyboardType="number-pad"
            secureTextEntry={hideAccount}
            maxLength={18}
            value={cleanAc}
            onChangeText={(t) => {
              onChangeAccountNumber(t.replace(/\D/g, ''));
              onVerifiedBankChange(null);
              setVerifyError('');
            }}
          />
          <TouchableOpacity
            onPress={() => setHideAccount((v) => !v)}
            hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
          >
            <Ionicons
              name={hideAccount ? 'eye-outline' : 'eye-off-outline'}
              size={18}
              color="#64748B"
            />
          </TouchableOpacity>
        </View>
      </View>

      {/* 2. Confirm Account Number */}
      <View style={styles.fieldBox}>
        <Text style={styles.fieldLabel}>CONFIRM ACCOUNT NUMBER *</Text>
        <View
          style={[
            styles.inputWrap,
            cleanConfirmAc.length > 0 && !acMatches && styles.inputWrapError,
            acMatches && styles.inputWrapOk,
          ]}
        >
          <TextInput
            style={styles.input}
            placeholder="Re-enter account number"
            placeholderTextColor="#94A3B8"
            keyboardType="number-pad"
            contextMenuHidden
            maxLength={18}
            value={cleanConfirmAc}
            onChangeText={(t) => {
              onChangeConfirmAccountNumber(t.replace(/\D/g, ''));
              onVerifiedBankChange(null);
              setVerifyError('');
            }}
          />
          {cleanConfirmAc.length > 0 && (
            <Ionicons
              name={acMatches ? 'checkmark-circle' : 'close-circle'}
              size={18}
              color={acMatches ? '#047A36' : '#DC2626'}
            />
          )}
        </View>
        {cleanConfirmAc.length > 0 && !acMatches ? (
          <Text style={styles.errorHint}>Account numbers do not match</Text>
        ) : null}
      </View>

      {/* 3. IFSC Code (auto-fills Bank & Branch) */}
      <View style={styles.fieldBox}>
        <Text style={styles.fieldLabel}>IFSC CODE *</Text>
        <View style={styles.inputWrap}>
          <TextInput
            style={styles.input}
            placeholder="Enter 11-character IFSC code"
            placeholderTextColor="#94A3B8"
            autoCapitalize="characters"
            maxLength={11}
            value={cleanIfsc}
            onChangeText={(t) => {
              onChangeIfscCode(t.toUpperCase().replace(/[^A-Z0-9]/g, ''));
              onVerifiedBankChange(null);
              setVerifyError('');
            }}
          />
          {ifscLoading ? (
            <ActivityIndicator size="small" color="#047A36" />
          ) : ifscInfo ? (
            <Ionicons name="checkmark-circle" size={18} color="#047A36" />
          ) : null}
        </View>

        {ifscInfo ? (
          <View style={styles.ifscBadge}>
            <Ionicons name="business-outline" size={15} color="#047A36" />
            <View style={{ flex: 1, marginLeft: 8 }}>
              <Text style={styles.ifscBank}>{ifscInfo.bank}</Text>
              {ifscInfo.branch ? (
                <Text style={styles.ifscBranch} numberOfLines={1}>
                  {ifscInfo.branch}
                </Text>
              ) : null}
            </View>
          </View>
        ) : ifscError ? (
          <Text style={styles.errorHint}>{ifscError}</Text>
        ) : null}
      </View>

      {verifyError ? (
        <View style={styles.errorBanner}>
          <Ionicons name="alert-circle" size={16} color="#DC2626" />
          <Text style={styles.errorBannerText}>{verifyError}</Text>
        </View>
      ) : null}

      {/* Verify Button OR Verified Bank Confirmation Box */}
      {verifiedBank ? (
        <View style={styles.verifiedCard}>
          <View style={styles.verifiedTopRow}>
            <View style={styles.verifiedPill}>
              <Ionicons
                name={verifiedBank.method === 'ifsc_check' ? 'checkmark-circle' : 'shield-checkmark'}
                size={14}
                color="#047A36"
              />
              <Text style={styles.verifiedPillText}>
                {verifiedBank.method === 'ifsc_check' ? 'IFSC & DETAILS CHECKED' : 'BANK ACCOUNT VERIFIED'}
              </Text>
            </View>
            <TouchableOpacity onPress={() => onVerifiedBankChange(null)}>
              <Text style={styles.changeLink}>Change</Text>
            </TouchableOpacity>
          </View>
          <Text style={styles.verifiedHolder}>{verifiedBank.accountHolderName}</Text>
          <Text style={styles.verifiedBankLine}>
            {verifiedBank.bankName} •••• {verifiedBank.accountNumber.slice(-4)}
          </Text>
          {verifiedBank.branchName ? (
            <Text style={styles.verifiedBranch}>
              {verifiedBank.ifscCode} • {verifiedBank.branchName}
            </Text>
          ) : null}
          {verifiedBank.sharedBankWarning && verifiedBank.sharedBankMessage ? (
            <View style={styles.sharedBankNotice}>
              <Ionicons name="warning-outline" size={15} color="#B45309" />
              <Text style={styles.sharedBankNoticeText}>{verifiedBank.sharedBankMessage}</Text>
            </View>
          ) : null}
        </View>
      ) : (
        <TouchableOpacity
          style={[
            styles.verifyBtn,
            (!acMatches || !ifscValid || verifying) && styles.verifyBtnDisabled,
          ]}
          disabled={!acMatches || !ifscValid || verifying}
          onPress={handleRunVerify}
          activeOpacity={0.85}
        >
          {verifying ? (
            <ActivityIndicator size="small" color="#FFFFFF" />
          ) : (
            <>
              <Ionicons name="shield-checkmark-outline" size={17} color="#FFFFFF" style={{ marginRight: 6 }} />
              <Text style={styles.verifyBtnText}>Verify Bank Account</Text>
            </>
          )}
        </TouchableOpacity>
      )}
    </View>
  );
};

const styles = StyleSheet.create({
  fieldBox: {
    marginBottom: 16,
  },
  fieldLabel: {
    fontFamily: 'PlusJakartaSans-SemiBold',
    fontSize: 11.5,
    color: '#475569',
    letterSpacing: 0.4,
    marginBottom: 7,
  },
  inputWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#FFFFFF',
    borderWidth: 1.2,
    borderColor: '#CBD5E1',
    borderRadius: 12,
    paddingHorizontal: 14,
    height: 48,
    gap: 8,
  },
  inputWrapError: {
    borderColor: '#EF4444',
    backgroundColor: '#FEF2F2',
  },
  inputWrapOk: {
    borderColor: '#047A36',
  },
  input: {
    flex: 1,
    fontFamily: 'PlusJakartaSans-Medium',
    fontSize: 14.5,
    color: '#0F172A',
  },
  errorHint: {
    fontFamily: 'PlusJakartaSans-Medium',
    fontSize: 12,
    color: '#DC2626',
    marginTop: 5,
  },
  ifscBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#ECFDF5',
    borderWidth: 1,
    borderColor: '#BBF7D0',
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 8,
    marginTop: 8,
  },
  ifscBank: {
    fontFamily: 'PlusJakartaSans-Bold',
    fontSize: 12.5,
    color: '#065F46',
  },
  ifscBranch: {
    fontFamily: 'PlusJakartaSans-Regular',
    fontSize: 11.5,
    color: '#047857',
    marginTop: 1,
  },
  errorBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: '#FEF2F2',
    borderWidth: 1,
    borderColor: '#FECACA',
    borderRadius: 10,
    padding: 10,
    marginBottom: 12,
  },
  errorBannerText: {
    flex: 1,
    fontFamily: 'PlusJakartaSans-Medium',
    fontSize: 12.5,
    lineHeight: 16,
    includeFontPadding: false,
    textAlignVertical: 'center',
    color: '#B91C1C',
  },
  verifyBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#0F172A',
    height: 46,
    borderRadius: 12,
    marginBottom: 14,
  },
  verifyBtnDisabled: {
    opacity: 0.45,
  },
  verifyBtnText: {
    fontFamily: 'PlusJakartaSans-SemiBold',
    fontSize: 14,
    lineHeight: 18,
    includeFontPadding: false,
    textAlignVertical: 'center',
    color: '#FFFFFF',
  },
  verifiedCard: {
    backgroundColor: '#ECFDF5',
    borderWidth: 1.2,
    borderColor: '#86EFAC',
    borderRadius: 14,
    padding: 14,
    marginBottom: 14,
  },
  verifiedTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 8,
  },
  verifiedPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
  },
  verifiedPillText: {
    fontFamily: 'PlusJakartaSans-Bold',
    fontSize: 11,
    lineHeight: 14,
    includeFontPadding: false,
    textAlignVertical: 'center',
    color: '#047A36',
    letterSpacing: 0.4,
  },
  changeLink: {
    fontFamily: 'PlusJakartaSans-SemiBold',
    fontSize: 12.5,
    color: '#047A36',
    textDecorationLine: 'underline',
  },
  verifiedHolder: {
    fontFamily: 'PlusJakartaSans-Bold',
    fontSize: 15,
    color: '#0F172A',
  },
  verifiedBankLine: {
    fontFamily: 'PlusJakartaSans-SemiBold',
    fontSize: 13.5,
    color: '#1E293B',
    marginTop: 2,
  },
  verifiedBranch: {
    fontFamily: 'PlusJakartaSans-Regular',
    fontSize: 12,
    color: '#475569',
    marginTop: 2,
  },
  sharedBankNotice: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 6,
    marginTop: 10,
    backgroundColor: '#FFFBEB',
    borderWidth: 1,
    borderColor: '#FDE68A',
    borderRadius: 10,
    paddingHorizontal: 10,
    paddingVertical: 8,
  },
  sharedBankNoticeText: {
    flex: 1,
    fontFamily: 'PlusJakartaSans-Medium',
    fontSize: 12,
    color: '#92400E',
    lineHeight: 17,
  },
});
