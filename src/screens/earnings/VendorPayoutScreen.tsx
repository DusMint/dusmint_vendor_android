import React, { useState, useEffect } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  StatusBar,
  Modal,
  Vibration,
  Animated,
} from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Defs, LinearGradient as SvgGradient, Stop, Rect } from 'react-native-svg';
import { Ionicons } from '@expo/vector-icons';
import { useVendorAuthStore } from '../../state/useVendorAuthStore';
import { dusmintApi } from '../../api-client/client';
import { VendorSettlementRecord } from '../../api-client/types';

// Indian Currency Formatter with commas and NO decimals
const formatRupee = (val: number): string => {
  const rounded = Math.round(val);
  return '₹' + rounded.toLocaleString('en-IN');
};

interface Props {
  visible: boolean;
  onClose: () => void;
  payoutUpi: string;
  remainingSettlement: number;
  recentSettlements?: VendorSettlementRecord[];
  onSettlementRequested?: (amount: number) => void;
}

interface SettlementRecord {
  id: string;
  dateStr: string;
  amount: number;
  refId: string;
  status: string;
  upiId: string;
}

export const VendorPayoutScreen: React.FC<Props> = ({
  visible,
  onClose,
  payoutUpi,
  remainingSettlement,
  recentSettlements = [],
  onSettlementRequested,
}) => {
  const insets = useSafeAreaInsets();
  const activeVendor = useVendorAuthStore((s) => s.activeVendor);

  const mapServerSettlements = (rows: VendorSettlementRecord[]): SettlementRecord[] =>
    rows.map((r, idx) => ({
      id: r.id || `st-${idx}`,
      dateStr: r.dateStr || r.date || 'Recent',
      amount: Math.round((r.amountPaise || 0) / 100),
      refId: r.refId || '',
      status: r.status || 'Processing',
      upiId: r.upiId || payoutUpi || 'Configured UPI',
    }));

  const [balance, setBalance] = useState(Math.max(0, remainingSettlement));
  const [settlementList, setSettlementList] = useState<SettlementRecord[]>(() =>
    mapServerSettlements(recentSettlements)
  );
  const [confirmModalVisible, setConfirmModalVisible] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [toastNotice, setToastNotice] = useState<{ text: string; isError?: boolean } | null>(null);

  useEffect(() => {
    setBalance(Math.max(0, remainingSettlement));
  }, [remainingSettlement]);

  useEffect(() => {
    setSettlementList(mapServerSettlements(recentSettlements));
  }, [recentSettlements, payoutUpi]);

  const handleRequestPayoutPress = () => {
    if (submitting || balance <= 0) return;
    try {
      Vibration.vibrate(20);
    } catch {}
    setConfirmModalVisible(true);
  };

  const handleConfirmTransfer = async () => {
    if (!activeVendor?.id || submitting) return;
    setConfirmModalVisible(false);
    setSubmitting(true);
    try {
      Vibration.vibrate([10, 30, 20]);
    } catch {}

    try {
      const res = await dusmintApi.requestVendorPayout(activeVendor.id, payoutUpi);
      const transferAmount = res.totalAmountRupees || balance;
      const newRecord: SettlementRecord = {
        id: `st-${Date.now()}`,
        dateStr: 'Just now, Instant',
        amount: transferAmount,
        refId: res.refId,
        status: 'Processing',
        upiId: res.upiId || payoutUpi,
      };
      setSettlementList((prev) => [newRecord, ...prev]);
      setBalance(0);
      onSettlementRequested?.(transferAmount);
      setToastNotice({
        text: `Payout of ${formatRupee(transferAmount)} requested to ${res.upiId}!`,
      });
    } catch (err: any) {
      const msg =
        err?.response?.data?.message ||
        err?.message ||
        'Could not submit payout request. Please try again.';
      setToastNotice({ text: msg, isError: true });
    } finally {
      setSubmitting(false);
      setTimeout(() => {
        setToastNotice(null);
      }, 3200);
    }
  };

  return (
    <Modal visible={visible} animationType="slide" statusBarTranslucent onRequestClose={onClose}>
      <SafeAreaView style={styles.container} edges={['top']}>
        <StatusBar barStyle="dark-content" />

        {/* Soft Green Gradient Accent Header Background */}
        <View style={StyleSheet.absoluteFill} pointerEvents="none">
          <Svg width="100%" height={260}>
            <Defs>
              <SvgGradient id="payoutAccentGrad" x1="0" y1="0" x2="0" y2="1">
                <Stop offset="0%" stopColor="#E8F5EC" />
                <Stop offset="100%" stopColor="#FFFFFF" />
              </SvgGradient>
            </Defs>
            <Rect width="100%" height={260} fill="url(#payoutAccentGrad)" />
          </Svg>
        </View>

        {/* Header Row - Aligned to exact vertical position & typography of Earnings */}
        <View style={styles.headerRow}>
          <Text style={styles.screenTitle}>Payouts</Text>
          <TouchableOpacity style={styles.closeBtn} onPress={onClose} hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}>
            <Ionicons name="close" size={20} color="#0F172A" />
          </TouchableOpacity>
        </View>

        <ScrollView
          contentContainerStyle={[styles.scrollContent, { paddingBottom: insets.bottom + 40 }]}
          showsVerticalScrollIndicator={false}
        >
          {/* Card 1: Available Remaining Settlement Card */}
          <View style={styles.balanceCard}>
            <View style={styles.balanceTopRow}>
              <Text style={styles.balanceLabel}>BALANCE</Text>
              <View style={styles.verifiedTag}>
                <Ionicons name="checkmark-circle" size={12} color="#047A36" style={{ marginRight: 4 }} />
                <Text style={styles.verifiedTagText}>
                  {activeVendor?.bank_verified ? 'Verified Bank Account' : 'Linked Bank Account'}
                </Text>
              </View>
            </View>

            <Text style={styles.balanceAmountText}>{formatRupee(balance)}</Text>
            <Text style={styles.balanceSubText}>
              {payoutUpi || 'Bank Account Not Configured'}
            </Text>

            {/* Concise Auto-Settlement Notice */}
            <View style={styles.infoBanner}>
              <Ionicons name="time-outline" size={15} color="#0F172A" style={{ marginRight: 6 }} />
              <Text style={styles.infoBannerText}>
                Auto-settles daily at 09:30 PM
              </Text>
            </View>
          </View>

          {/* Instant Payout Action */}
          <TouchableOpacity
            style={[
              styles.instantPayoutBtn,
              { marginBottom: 20 },
              (balance <= 0 || submitting) && styles.instantPayoutBtnDisabled,
            ]}
            onPress={handleRequestPayoutPress}
            disabled={balance <= 0 || submitting}
            activeOpacity={0.85}
          >
            <Ionicons name="flash" size={16} color="#FFFFFF" style={{ marginRight: 6 }} />
            <Text style={styles.instantPayoutBtnText}>
              {submitting
                ? 'Requesting Payout...'
                : balance > 0
                ? `Instant Payout (${formatRupee(balance)})`
                : 'All Settled'}
            </Text>
          </TouchableOpacity>

          {/* Card 3: Settlement History */}
          <View style={styles.sectionHeaderRow}>
            <Text style={styles.sectionTitle}>Settlements</Text>
            <Text style={styles.sectionCountText}>{settlementList.length} total</Text>
          </View>

          <View style={styles.unifiedCard}>
            {settlementList.length === 0 ? (
              <View style={{ padding: 24, alignItems: 'center' }}>
                <Text style={{ fontFamily: 'PlusJakartaSans-Medium', fontSize: 13.5, color: '#64748B' }}>
                  No payout requests yet
                </Text>
              </View>
            ) : (
              settlementList.map((st, idx) => {
                const lowerStatus = st.status.toLowerCase();
                const isProcessing = lowerStatus === 'processing' || lowerStatus === 'pending';
                const isFailed = lowerStatus === 'failed' || lowerStatus === 'rejected';
                const chipLabel = isProcessing ? 'Processing' : isFailed ? 'Failed' : 'Paid';
                return (
                  <View key={st.id}>
                    <View style={styles.settlementRow}>
                      <View style={styles.txTopRow}>
                        <Text style={styles.txDate}>{st.dateStr}</Text>
                        <Text style={styles.txAmount}>+{formatRupee(st.amount)}</Text>
                      </View>

                      <View style={styles.txBottomRow}>
                        <View style={styles.txUpiInfo}>
                          <Ionicons
                            name={isFailed ? 'alert-circle' : isProcessing ? 'time-outline' : 'checkmark-circle'}
                            size={15}
                            color={isFailed ? '#DC2626' : isProcessing ? '#D97706' : '#047A36'}
                            style={{ marginRight: 6 }}
                          />
                          <Text style={styles.txUpiText} numberOfLines={1}>
                            {isFailed ? `Failed (${st.upiId})` : `Sent to ${st.upiId}`}
                          </Text>
                        </View>
                        <View
                          style={[
                            styles.txStatusPill,
                            isProcessing && styles.txStatusPillProcessing,
                            isFailed && { backgroundColor: '#FEE2E2' },
                          ]}
                        >
                          <Text
                            style={[
                              styles.txStatusText,
                              isProcessing && styles.txStatusTextProcessing,
                              isFailed && { color: '#DC2626' },
                            ]}
                          >
                            {chipLabel}
                          </Text>
                        </View>
                      </View>
                    </View>
                    {idx < settlementList.length - 1 && <View style={styles.rowDivider} />}
                  </View>
                );
              })
            )}
          </View>
        </ScrollView>

        {/* Floating Toast Message */}
        {toastNotice && (
          <View
            style={[
              styles.toastContainer,
              { bottom: Math.max(insets.bottom, 16) + 12 },
              toastNotice.isError && { backgroundColor: '#DC2626' },
            ]}
          >
            <Ionicons
              name={toastNotice.isError ? 'alert-circle' : 'checkmark-circle'}
              size={18}
              color="#FFFFFF"
              style={{ marginRight: 8 }}
            />
            <Text style={styles.toastText}>{toastNotice.text}</Text>
          </View>
        )}

        {/* Confirmation Modal for Instant Payout */}
        <Modal visible={confirmModalVisible} transparent animationType="fade" statusBarTranslucent onRequestClose={() => setConfirmModalVisible(false)}>
          <View style={styles.modalOverlay}>
            <TouchableOpacity style={styles.modalBackdrop} activeOpacity={1} onPress={() => setConfirmModalVisible(false)} />
            <View style={styles.modalContent}>
              <View style={styles.modalIconCircle}>
                <Ionicons name="card-outline" size={26} color="#0F172A" />
              </View>

              <Text style={styles.modalTitle}>Confirm Instant Payout</Text>
              <Text style={styles.modalSub}>
                Funds will be transferred directly to your verified bank account via IMPS/NEFT within 15 minutes.
              </Text>

              <View style={styles.modalSummaryBox}>
                <View style={styles.modalSummaryRow}>
                  <Text style={styles.modalSummaryLabel}>Transfer Amount</Text>
                  <Text style={styles.modalSummaryVal}>{formatRupee(balance)}</Text>
                </View>
                <View style={styles.modalSummaryRow}>
                  <Text style={styles.modalSummaryLabel}>Linked Account</Text>
                  <Text style={styles.modalSummaryValUpi}>{payoutUpi || 'Bank Account Not Configured'}</Text>
                </View>
                <View style={styles.modalSummaryRow}>
                  <Text style={styles.modalSummaryLabel}>Processing Fee</Text>
                  <Text style={styles.modalSummaryFree}>Free (₹0 Fee)</Text>
                </View>
              </View>

              <View style={styles.modalActionsRow}>
                <TouchableOpacity
                  style={styles.modalCancelBtn}
                  onPress={() => setConfirmModalVisible(false)}
                  activeOpacity={0.7}
                >
                  <Text style={styles.modalCancelText}>Cancel</Text>
                </TouchableOpacity>

                <TouchableOpacity
                  style={styles.modalConfirmBtn}
                  onPress={handleConfirmTransfer}
                  activeOpacity={0.85}
                >
                  <Text style={styles.modalConfirmText}>Confirm & Transfer</Text>
                </TouchableOpacity>
              </View>
            </View>
          </View>
        </Modal>
      </SafeAreaView>
    </Modal>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#FFFFFF',
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 20,
    marginTop: 16,
    marginBottom: 16,
  },
  screenTitle: {
    fontFamily: 'PlusJakartaSans-Medium',
    fontSize: 26,
    color: '#111117',
    letterSpacing: -0.5,
  },
  closeBtn: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: '#F1F5F9',
    alignItems: 'center',
    justifyContent: 'center',
  },
  scrollContent: {
    paddingHorizontal: 20,
    paddingTop: 4,
  },
  balanceCard: {
    backgroundColor: '#FFFFFF',
    borderWidth: 1.5,
    borderColor: '#BBF7D0',
    borderRadius: 20,
    padding: 18,
    marginBottom: 14,
    shadowColor: '#047A36',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.08,
    shadowRadius: 8,
    elevation: 3,
  },
  balanceTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 10,
  },
  balanceLabel: {
    fontSize: 12,
    fontFamily: 'PlusJakartaSans-Medium',
    color: '#047A36',
    letterSpacing: 0.8,
  },
  verifiedTag: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#ECFDF5',
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: '#A7F3D0',
    flexShrink: 0,
  },
  verifiedTagText: {
    fontSize: 12,
    lineHeight: 15,
    includeFontPadding: false,
    textAlignVertical: 'center',
    fontFamily: 'PlusJakartaSans-Medium',
    color: '#047A36',
  },
  balanceAmountText: {
    fontFamily: 'PlusJakartaSans-Medium',
    fontSize: 36,
    color: '#0F172A',
    letterSpacing: -1,
  },
  balanceSubText: {
    fontSize: 14,
    color: '#334155',
    fontFamily: 'PlusJakartaSans-Medium',
    marginTop: 6,
    marginBottom: 16,
  },
  infoBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#ECFDF5',
    borderRadius: 12,
    padding: 12,
    borderWidth: 1,
    borderColor: '#A7F3D0',
  },
  infoBannerText: {
    fontSize: 13,
    color: '#047A36',
    lineHeight: 18,
    includeFontPadding: false,
    textAlignVertical: 'center',
    flex: 1,
    fontFamily: 'PlusJakartaSans-Medium',
  },
  actionCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 18,
    borderWidth: 1.5,
    borderColor: '#CBD5E1',
    padding: 16,
    marginBottom: 16,
    shadowColor: '#000000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.03,
    shadowRadius: 4,
    elevation: 1,
  },
  actionTitle: {
    fontFamily: 'PlusJakartaSans-Medium',
    fontSize: 15,
    color: '#0F172A',
    marginBottom: 12,
  },
  instantPayoutBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#047A36',
    borderRadius: 14,
    height: 48,
    shadowColor: '#047A36',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.18,
    shadowRadius: 4,
    elevation: 2,
  },
  instantPayoutBtnDisabled: {
    backgroundColor: '#94A3B8',
    shadowOpacity: 0,
    elevation: 0,
  },
  instantPayoutBtnText: {
    fontFamily: 'PlusJakartaSans-Medium',
    fontSize: 13.5,
    lineHeight: 17,
    includeFontPadding: false,
    textAlignVertical: 'center',
    color: '#FFFFFF',
  },
  sectionHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 10,
  },
  sectionTitle: {
    fontFamily: 'PlusJakartaSans-Medium',
    fontSize: 16,
    color: '#111117',
    letterSpacing: -0.2,
  },
  sectionCountText: {
    fontSize: 11.5,
    fontFamily: 'PlusJakartaSans-Medium',
    color: '#9CA3AF',
  },
  unifiedCard: {
    backgroundColor: '#FFFFFF',
    borderWidth: 1.5,
    borderColor: '#CBD5E1',
    borderRadius: 18,
    paddingHorizontal: 16,
    paddingVertical: 4,
    marginBottom: 16,
    shadowColor: '#000000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.03,
    shadowRadius: 4,
    elevation: 1,
  },
  settlementRow: {
    paddingVertical: 14,
  },
  rowDivider: {
    height: 1,
    backgroundColor: '#E2E8F0',
  },
  txTopRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 6,
  },
  txDate: {
    fontSize: 13.5,
    fontFamily: 'PlusJakartaSans-Medium',
    color: '#334155',
  },
  txAmount: {
    fontFamily: 'PlusJakartaSans-Medium',
    fontSize: 20,
    color: '#047A36',
  },
  txBottomRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  txUpiInfo: {
    flexDirection: 'row',
    alignItems: 'center',
    flex: 1,
    marginRight: 8,
  },
  statusDot: {
    width: 7,
    height: 7,
    borderRadius: 3.5,
    backgroundColor: '#047A36',
    marginRight: 6,
  },
  statusDotProcessing: {
    backgroundColor: '#D97706',
  },
  txUpiText: {
    fontSize: 13.5,
    lineHeight: 17,
    includeFontPadding: false,
    textAlignVertical: 'center',
    color: '#0F172A',
    fontFamily: 'PlusJakartaSans-Medium',
  },
  txStatusPill: {
    backgroundColor: '#ECFDF5',
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 6,
    borderWidth: 1,
    borderColor: '#A7F3D0',
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },
  txStatusPillProcessing: {
    backgroundColor: '#FEF3C7',
    borderWidth: 1,
    borderColor: '#FDE68A',
  },
  txStatusText: {
    fontSize: 12,
    lineHeight: 15,
    includeFontPadding: false,
    textAlignVertical: 'center',
    fontFamily: 'PlusJakartaSans-Medium',
    color: '#047A36',
  },
  txStatusTextProcessing: {
    fontSize: 12,
    lineHeight: 15,
    includeFontPadding: false,
    textAlignVertical: 'center',
    fontFamily: 'PlusJakartaSans-Medium',
    color: '#B45309',
  },
  toastContainer: {
    position: 'absolute',
    bottom: 24,
    left: 20,
    right: 20,
    backgroundColor: '#0F172A',
    borderRadius: 14,
    paddingVertical: 12,
    paddingHorizontal: 16,
    flexDirection: 'row',
    alignItems: 'center',
    shadowColor: '#000000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.25,
    shadowRadius: 8,
    elevation: 6,
    zIndex: 999,
  },
  toastText: {
    color: '#FFFFFF',
    fontSize: 13,
    lineHeight: 17,
    includeFontPadding: false,
    textAlignVertical: 'center',
    fontFamily: 'PlusJakartaSans-Medium',
    flex: 1,
  },
  // Modal Confirmation Styles
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.45)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 20,
  },
  modalBackdrop: {
    ...StyleSheet.absoluteFillObject,
  },
  modalContent: {
    backgroundColor: '#FFFFFF',
    borderRadius: 24,
    padding: 22,
    width: '100%',
    maxWidth: 360,
    alignItems: 'center',
    shadowColor: '#000000',
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.2,
    shadowRadius: 12,
    elevation: 8,
  },
  modalIconCircle: {
    width: 52,
    height: 52,
    borderRadius: 26,
    backgroundColor: '#DCFCE7',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 14,
  },
  modalTitle: {
    fontFamily: 'PlusJakartaSans-Medium',
    fontSize: 18,
    color: '#0F172A',
    marginBottom: 6,
  },
  modalSub: {
    fontSize: 12,
    color: '#64748B',
    textAlign: 'center',
    lineHeight: 18,
    marginBottom: 16,
  },
  modalSummaryBox: {
    width: '100%',
    backgroundColor: '#F8FAFC',
    borderRadius: 14,
    padding: 14,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    marginBottom: 20,
  },
  modalSummaryRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: 4,
  },
  modalSummaryLabel: {
    fontSize: 12,
    color: '#64748B',
  },
  modalSummaryVal: {
    fontFamily: 'PlusJakartaSans-Medium',
    fontSize: 14,
    color: '#0F172A',
  },
  modalSummaryValUpi: {
    fontSize: 12.5,
    fontFamily: 'PlusJakartaSans-Medium',
    color: '#047A36',
  },
  modalSummaryFree: {
    fontFamily: 'PlusJakartaSans-Medium',
    fontSize: 12,
    color: '#059669',
  },
  modalActionsRow: {
    flexDirection: 'row',
    gap: 10,
    width: '100%',
  },
  modalCancelBtn: {
    flex: 1,
    height: 44,
    borderRadius: 12,
    backgroundColor: '#F1F5F9',
    alignItems: 'center',
    justifyContent: 'center',
  },
  modalCancelText: {
    fontSize: 13,
    lineHeight: 16,
    includeFontPadding: false,
    textAlignVertical: 'center',
    fontFamily: 'PlusJakartaSans-Medium',
    color: '#64748B',
  },
  modalConfirmBtn: {
    flex: 1.6,
    height: 44,
    borderRadius: 12,
    backgroundColor: '#047A36',
    alignItems: 'center',
    justifyContent: 'center',
  },
  modalConfirmText: {
    fontFamily: 'PlusJakartaSans-Medium',
    fontSize: 13,
    lineHeight: 16,
    includeFontPadding: false,
    textAlignVertical: 'center',
    color: '#FFFFFF',
  },
});
