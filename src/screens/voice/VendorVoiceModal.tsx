import React, { useState, useEffect, useRef, useCallback } from 'react';
import {
  View,
  Text,
  StyleSheet,
  Modal,
  TouchableOpacity,
  Animated,
  Vibration,
  ScrollView,
  Platform,
  StatusBar,
  PermissionsAndroid,
  DeviceEventEmitter,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import {
  isGoogleSpeechAvailable,
  startGoogleSpeech,
  stopGoogleSpeech,
} from '../../utils/GoogleSpeech';
import {
  parseVendorVoiceCommand,
  ParsedVendorCommand,
  formatStockQuantityLabel,
} from '../../services/vendorVoiceCommandParser';
import {
  isSpeechRecognitionSupported,
  requestSpeechPermissions,
  startSpeechRecognition,
  stopSpeechRecognition,
  useSafeSpeechEvent,
} from '../../services/safeSpeechService';
import { useVendorStockStore } from '../../state/useVendorStockStore';
import { useVendorAuthStore } from '../../state/useVendorAuthStore';
import { speakConfirmationAloud, stopSpeaking } from '../../services/textToSpeechService';
import { dusmintApi } from '../../api-client/client';

interface Props {
  visible: boolean;
  onClose: () => void;
  onOpenRecharge?: () => void;
}

interface PendingConfirmation {
  title: string;
  prompt: string;
  confirmLabel?: string;
  options?: Array<{ label: string; onSelect: () => void }>;
  onConfirm?: () => void;
  onCancel: () => void;
}

const QUICK_COMMANDS = [
  { label: '+ 20 kg Potato', text: '20 kilo Aloo add karo' },
  { label: '- 5 kg Onion', text: '5 kilo Pyaaz kam karo' },
  { label: '₹ Rate Tomato 40', text: 'Tamatar ka rate 40' },
  { label: '✓ Accept Order', text: 'Naya order accept karo' },
  { label: '📦 Order Ready', text: 'Order pack ho gaya' },
  { label: '✕ Close Shop', text: 'Dukan band karo' },
  { label: "₹ Today's Earnings", text: 'Aaj kitna kamaya' },
];

function generateVoiceSealQr(partId: string): string {
  const shortId =
    String(partId || 'PART')
      .replace(/[^a-zA-Z0-9]/g, '')
      .slice(0, 6)
      .toUpperCase() || 'PACKED';
  return `DM-SEAL-${shortId}-${String(Date.now()).slice(-4)}`;
}

export const VendorVoiceModal: React.FC<Props> = ({ visible, onClose, onOpenRecharge }) => {
  const insets = useSafeAreaInsets();
  const [hasResult, setHasResult] = useState(false);
  const [transcript, setTranscript] = useState('');
  const [lastExecutedCommand, setLastExecutedCommand] = useState<ParsedVendorCommand | null>(null);
  const [pendingConfirmation, setPendingConfirmation] = useState<PendingConfirmation | null>(null);
  const [undoState, setUndoState] = useState<(() => void) | null>(null);
  const [undoTimerSeconds, setUndoTimerSeconds] = useState(5);
  const [requiresRecharge, setRequiresRecharge] = useState(false);

  const selectedLanguage = useVendorAuthStore((s) => s.selectedLanguage || 'hi');
  const isStoreOpen = useVendorAuthStore((s) => s.isStoreOpen);
  const setStoreOpen = useVendorAuthStore((s) => s.setStoreOpen);
  const setPendingOrdersCount = useVendorAuthStore((s) => s.setPendingOrdersCount);
  const pendingOrdersCount = useVendorAuthStore((s) => s.pendingOrdersCount ?? 0);

  const undoProgressAnim = useRef(new Animated.Value(1)).current;
  const sheetSlideAnim = useRef(new Animated.Value(340)).current;
  const timerRef = useRef<NodeJS.Timeout | null>(null);
  const stockHydrationRef = useRef<Promise<void> | null>(null);

  const speakLocalized = useCallback(
    (hiText?: string, enText?: string) => {
      const isEn = selectedLanguage === 'en';
      const spoken = isEn ? enText || hiText : hiText || enText;
      if (spoken) {
        void speakConfirmationAloud(spoken, isEn ? 'en-IN' : 'hi-IN');
      }
    },
    [selectedLanguage]
  );

  // Hydrate vendor stock into Zustand even if partner has not opened the Stock tab yet
  const ensureVendorStockLoaded = useCallback(async () => {
    if (useVendorStockStore.getState().items.length > 0) return;
    if (stockHydrationRef.current) {
      await stockHydrationRef.current;
      return;
    }

    const hydratePromise = (async () => {
      try {
        const authState = useVendorAuthStore.getState();
        let vendorId = authState.activeVendor?.id;
        if (!vendorId && authState.user?.phone) {
          const cleanPhone = authState.user.phone.replace(/\D/g, '').slice(-10);
          const profile = await dusmintApi.getMyVendorProfile(cleanPhone).catch(() => null);
          if (profile?.id) {
            vendorId = profile.id;
            useVendorAuthStore.getState().setActiveVendor(profile);
          }
        }
        if (vendorId) {
          const stock = await dusmintApi.getVendorStock(vendorId).catch(() => null);
          if (Array.isArray(stock) && stock.length > 0) {
            useVendorStockStore.getState().setItems(stock);
          }
        }
      } finally {
        stockHydrationRef.current = null;
      }
    })();

    stockHydrationRef.current = hydratePromise;
    await hydratePromise;
  }, []);

  // Smooth slide-up animation for the bottom sheet only
  useEffect(() => {
    if (visible && hasResult) {
      sheetSlideAnim.setValue(340);
      Animated.spring(sheetSlideAnim, {
        toValue: 0,
        tension: 70,
        friction: 10,
        useNativeDriver: true,
      }).start();
    }
  }, [visible, hasResult, sheetSlideAnim]);

  const startUndoCountdown = useCallback(
    (reverseAction: (() => void) | null) => {
      if (timerRef.current) clearInterval(timerRef.current);
      if (!reverseAction) {
        setUndoState(null);
        return;
      }

      setUndoState(() => reverseAction);
      setUndoTimerSeconds(5);
      undoProgressAnim.setValue(1);

      Animated.timing(undoProgressAnim, {
        toValue: 0,
        duration: 5000,
        useNativeDriver: false,
      }).start();

      let remaining = 5;
      timerRef.current = setInterval(() => {
        remaining -= 1;
        setUndoTimerSeconds(remaining);
        if (remaining <= 0) {
          if (timerRef.current) clearInterval(timerRef.current);
          setUndoState(null);
        }
      }, 1000);
    },
    [undoProgressAnim]
  );

  // Execute the state change on active stores
  const applyCommandExecution = useCallback(
    (parsed: ParsedVendorCommand) => {
      try {
        Vibration.vibrate(35);
      } catch {}

      setRequiresRecharge(false);
      setLastExecutedCommand(parsed);

      let reverseAction: (() => void) | null = null;

      switch (parsed.action) {
        case 'ADD_STOCK':
        case 'SUBTRACT_STOCK': {
          if (parsed.matchedStockId) {
            const stockStore = useVendorStockStore.getState();
            const targetId = parsed.matchedStockId;
            const prevItem = stockStore.items.find((i) => i.id === targetId);
            const prevKg = prevItem?.stockKg ?? 0;
            const prevGrams = prevItem?.stockGrams ?? 0;
            const prevInStock = prevItem?.isInStock ?? true;

            const res = stockStore.updateStockDelta(targetId, parsed.deltaKg, parsed.deltaGrams);
            if (res) {
              const nextKg = res.item.stockKg ?? res.newKg;
              const nextG = res.item.stockGrams ?? 0;
              const qtyLabel = formatStockQuantityLabel(nextKg, nextG, res.item.unit);

              setLastExecutedCommand({
                ...parsed,
                userFeedbackHi: `${res.item.nameEn} अब ${qtyLabel} है।`,
                userFeedbackEn: `${res.item.nameEn} stock is now ${qtyLabel}.`,
              });

              dusmintApi
                .updateVendorStock(targetId, {
                  stockKg: nextKg,
                  stockGrams: nextG,
                  inStock: res.item.isInStock,
                })
                .catch(() => {});

              reverseAction = () => {
                const curItem = stockStore.items.find((i) => i.id === targetId);
                if (curItem) {
                  const backDeltaTotal =
                    (prevKg * 1000 + prevGrams) -
                    ((curItem.stockKg ?? 0) * 1000 + (curItem.stockGrams ?? 0));
                  const bKg = Math.trunc(backDeltaTotal / 1000);
                  const bG = backDeltaTotal % 1000;
                  stockStore.updateStockDelta(targetId, bKg, bG);
                  if (prevInStock !== (prevKg * 1000 + prevGrams > 0)) {
                    stockStore.toggleStockStatus(targetId, prevInStock);
                  }
                }
                dusmintApi
                  .updateVendorStock(targetId, {
                    stockKg: prevKg,
                    stockGrams: prevGrams,
                    inStock: prevInStock,
                  })
                  .catch(() => {});
              };
            }
          }
          break;
        }

        case 'SET_OUT_OF_STOCK': {
          if (parsed.matchedStockId) {
            const targetId = parsed.matchedStockId;
            const stockStore = useVendorStockStore.getState();
            const prevItem = stockStore.items.find((i) => i.id === targetId);
            const prevKg = prevItem?.stockKg ?? 10;
            const prevGrams = prevItem?.stockGrams ?? 0;

            stockStore.toggleStockStatus(targetId, false);
            dusmintApi
              .updateVendorStock(targetId, { inStock: false, stockKg: 0, stockGrams: 0 })
              .catch(() => {});
            reverseAction = () => {
              const cur = stockStore.items.find((i) => i.id === targetId);
              if (cur) {
                stockStore.toggleStockStatus(targetId, true);
                if (prevKg > 0 || prevGrams > 0) {
                  const targetDelta = prevKg * 1000 + prevGrams - ((cur.stockKg ?? 0) * 1000 + (cur.stockGrams ?? 0));
                  if (targetDelta !== 0) {
                    stockStore.updateStockDelta(targetId, Math.trunc(targetDelta / 1000), targetDelta % 1000);
                  }
                }
              }
              dusmintApi
                .updateVendorStock(targetId, {
                  inStock: true,
                  stockKg: prevKg,
                  stockGrams: prevGrams,
                })
                .catch(() => {});
            };
          }
          break;
        }

        case 'SET_IN_STOCK': {
          if (parsed.matchedStockId) {
            const targetId = parsed.matchedStockId;
            const stockStore = useVendorStockStore.getState();
            const prevItem = stockStore.items.find((i) => i.id === targetId);
            const prevKg = prevItem?.stockKg ?? 0;
            const prevGrams = prevItem?.stockGrams ?? 0;
            const prevInStock = prevItem?.isInStock ?? false;

            const toggled = stockStore.toggleStockStatus(targetId, true);
            const nextKg = toggled?.item.stockKg ?? 10;
            const nextG = toggled?.item.stockGrams ?? 0;
            dusmintApi
              .updateVendorStock(targetId, {
                inStock: true,
                stockKg: nextKg,
                stockGrams: nextG,
              })
              .catch(() => {});
            reverseAction = () => {
              stockStore.toggleStockStatus(targetId, prevInStock);
              dusmintApi
                .updateVendorStock(targetId, {
                  inStock: prevInStock,
                  stockKg: prevKg,
                  stockGrams: prevGrams,
                })
                .catch(() => {});
            };
          }
          break;
        }

        case 'UPDATE_PRICE': {
          if (parsed.matchedStockId && parsed.newPriceRupees) {
            const targetId = parsed.matchedStockId;
            const nextPrice = parsed.newPriceRupees;
            const stockStore = useVendorStockStore.getState();
            const res = stockStore.updateItemPrice(targetId, nextPrice);
            dusmintApi.updateVendorStock(targetId, { price: nextPrice }).catch(() => {});
            if (res) {
              const oldPrice = res.prevPrice;
              reverseAction = () => {
                stockStore.updateItemPrice(targetId, oldPrice);
                dusmintApi.updateVendorStock(targetId, { price: oldPrice }).catch(() => {});
              };
            }
          }
          break;
        }

        case 'STORE_TOGGLE': {
          if (parsed.targetStoreOpen !== undefined) {
            const prev = isStoreOpen;
            const nextOpen = parsed.targetStoreOpen;
            const activeVendorId = useVendorAuthStore.getState().activeVendor?.id;
            setStoreOpen(nextOpen);
            if (activeVendorId) {
              dusmintApi.toggleVendorStatus(activeVendorId, nextOpen).catch((err: any) => {
                setStoreOpen(prev);
                if (
                  nextOpen === true &&
                  (err?.response?.status === 402 || err?.response?.data?.error === 'SUBSCRIPTION_REQUIRED')
                ) {
                  if (timerRef.current) clearInterval(timerRef.current);
                  setUndoState(null);
                  setRequiresRecharge(true);
                  const rechargeMsgEn =
                    'Active Daily ₹9 or Monthly ₹199 pack required to open store online.';
                  const rechargeMsgHi =
                    'दुकान ऑनलाइन खोलने के लिए Daily ₹9 या Monthly ₹199 पैक चालू होना ज़रूरी है।';
                  setLastExecutedCommand({
                    ...parsed,
                    userFeedbackEn: rechargeMsgEn,
                    userFeedbackHi: rechargeMsgHi,
                  });
                  speakLocalized(rechargeMsgHi, rechargeMsgEn);
                }
              });
            }
            reverseAction = () => {
              setStoreOpen(prev);
              if (activeVendorId) {
                dusmintApi.toggleVendorStatus(activeVendorId, prev).catch(() => {});
              }
            };
          }
          break;
        }

        case 'ORDER_ACCEPT': {
          setPendingOrdersCount(Math.max(0, pendingOrdersCount - 1));
          break;
        }

        default:
          break;
      }

      startUndoCountdown(reverseAction);
    },
    [
      isStoreOpen,
      pendingOrdersCount,
      setStoreOpen,
      setPendingOrdersCount,
      speakLocalized,
      startUndoCountdown,
    ]
  );

  // Command handler separating high-impact confirmation from low-impact undo-only
  const executeCommand = useCallback(
    (parsed: ParsedVendorCommand) => {
      // 1. High-Impact Actions Require Explicit Confirmation
      if (parsed.isHighImpact) {
        if (parsed.action === 'STORE_TOGGLE' && parsed.targetStoreOpen === false) {
          setPendingConfirmation({
            title: 'Close Shop?',
            prompt: 'Are you sure you want to close the shop? New online orders will stop.',
            confirmLabel: '✓ Yes, Close',
            onConfirm: () => {
              setPendingConfirmation(null);
              applyCommandExecution(parsed);
              speakLocalized('दुकान बंद कर दी गई है।', 'Shop has been closed.');
            },
            onCancel: () => {
              setPendingConfirmation(null);
              setLastExecutedCommand({
                ...parsed,
                userFeedbackHi: 'दुकान बंद करना रद्द कर दिया गया।',
                userFeedbackEn: 'Cancelled. Shop remains unchanged.',
              });
              speakLocalized('कार्रवाई रद्द कर दी गई।', 'Action cancelled.');
            },
          });
          speakLocalized('क्या आप दुकान बंद करना चाहते हैं?', 'Do you want to close the shop?');
          return;
        }

        if (parsed.action === 'SET_OUT_OF_STOCK') {
          const itemName = parsed.matchedItemNameEn || 'this item';
          setPendingConfirmation({
            title: `Mark ${itemName} Out of Stock?`,
            prompt: `Are you sure you want to mark ${itemName} as Out of Stock? Customers will not be able to order it.`,
            confirmLabel: '✓ Mark Out',
            onConfirm: () => {
              setPendingConfirmation(null);
              applyCommandExecution(parsed);
              speakLocalized(`${itemName} आउट ऑफ स्टॉक हो गया है।`, `${itemName} is marked out of stock.`);
            },
            onCancel: () => {
              setPendingConfirmation(null);
              setLastExecutedCommand({
                ...parsed,
                userFeedbackHi: 'कार्रवाई रद्द कर दी गई।',
                userFeedbackEn: 'Action cancelled.',
              });
              speakLocalized('कार्रवाई रद्द कर दी गई।', 'Action cancelled.');
            },
          });
          speakLocalized(
            `क्या ${itemName} को आउट ऑफ स्टॉक करना है?`,
            `Do you want to mark ${itemName} out of stock?`
          );
          return;
        }

        if (parsed.action === 'ORDER_ACCEPT' || parsed.action === 'ORDER_PACKED') {
          const isPackFlow = parsed.action === 'ORDER_PACKED';
          const activeVendorId = useVendorAuthStore.getState().activeVendor?.id;
          if (!activeVendorId) {
            setLastExecutedCommand({
              ...parsed,
              action: 'UNKNOWN',
              userFeedbackHi: 'दुकान प्रोफ़ाइल अभी लोड नहीं हुई है।',
              userFeedbackEn: 'Shop profile is not loaded yet.',
            });
            speakLocalized('दुकान प्रोफ़ाइल अभी लोड नहीं हुई है।', 'Shop profile not loaded yet.');
            return;
          }

          dusmintApi
            .getVendorOrders(activeVendorId)
            .then((orderList) => {
              const eligible = (Array.isArray(orderList) ? orderList : []).filter((o) =>
                isPackFlow ? o.status === 'accepted' || o.status === 'packing' : o.status === 'pending'
              );

              if (eligible.length === 0) {
                const emptyHi = isPackFlow
                  ? 'अभी पैक करने के लिए कोई स्वीकृत ऑर्डर नहीं है।'
                  : 'अभी कोई पेंडिंग ऑर्डर नहीं है।';
                const emptyEn = isPackFlow
                  ? 'No accepted orders waiting to be packed right now.'
                  : 'No pending orders waiting to be accepted.';
                setLastExecutedCommand({
                  ...parsed,
                  userFeedbackEn: emptyEn,
                  userFeedbackHi: emptyHi,
                });
                speakLocalized(emptyHi, emptyEn);
                return;
              }

              const runRealOrderMutation = async (target: (typeof eligible)[number]) => {
                try {
                  if (isPackFlow) {
                    const sealQr = generateVoiceSealQr(target.partId);
                    const packRes = await dusmintApi.packOrderPart(target.partId, { sealQr });
                    const otpNote = packRes?.pickupOtp ? ` Pickup OTP: ${packRes.pickupOtp}.` : '';
                    const doneHi = `ऑर्डर #${target.orderCode} पैक व तैयार हो गया है।${otpNote}`;
                    const doneEn = `Order #${target.orderCode} marked Packed & Ready!${otpNote}`;
                    applyCommandExecution(parsed);
                    setLastExecutedCommand({
                      ...parsed,
                      userFeedbackEn: doneEn,
                      userFeedbackHi: doneHi,
                    });
                    DeviceEventEmitter.emit('dusmint:orders_updated');
                    speakLocalized(doneHi, doneEn);
                  } else {
                    await dusmintApi.acceptVendorOrder(target.partId, activeVendorId);
                    const doneHi = `ऑर्डर #${target.orderCode} स्वीकार कर लिया गया है।`;
                    const doneEn = `Order #${target.orderCode} accepted!`;
                    applyCommandExecution(parsed);
                    setLastExecutedCommand({
                      ...parsed,
                      userFeedbackEn: doneEn,
                      userFeedbackHi: doneHi,
                    });
                    DeviceEventEmitter.emit('dusmint:orders_updated');
                    speakLocalized(doneHi, doneEn);
                  }
                } catch (err: any) {
                  const errMsg =
                    err?.response?.data?.message ||
                    (isPackFlow ? 'Could not mark order as packed.' : 'Could not accept that order.');
                  setLastExecutedCommand({
                    ...parsed,
                    action: 'UNKNOWN',
                    userFeedbackEn: errMsg,
                    userFeedbackHi: errMsg,
                  });
                  speakLocalized(errMsg, errMsg);
                }
              };

              const requested = parsed.orderCodeRequested
                ? eligible.find((o) =>
                    String(o.orderCode || '')
                      .toUpperCase()
                      .includes(parsed.orderCodeRequested!.replace('#', '').toUpperCase())
                  )
                : null;

              if (eligible.length === 1 || requested) {
                const target = requested || eligible[0];
                const title = isPackFlow
                  ? `Mark Order #${target.orderCode} Ready?`
                  : `Accept Order #${target.orderCode}?`;
                setPendingConfirmation({
                  title,
                  prompt: `${target.items?.length || 0} item(s) • Payout ₹${Math.round(
                    (target.netPayoutPaise ?? target.subtotalPaise) / 100
                  )}`,
                  confirmLabel: isPackFlow ? '✓ Mark Ready' : '✓ Accept',
                  onConfirm: () => {
                    setPendingConfirmation(null);
                    void runRealOrderMutation(target);
                  },
                  onCancel: () => {
                    setPendingConfirmation(null);
                    setLastExecutedCommand({
                      ...parsed,
                      userFeedbackHi: 'कार्रवाई रद्द कर दी गई।',
                      userFeedbackEn: 'Action cancelled.',
                    });
                    speakLocalized('कार्रवाई रद्द कर दी गई।', 'Action cancelled.');
                  },
                });
                speakLocalized(
                  isPackFlow
                    ? `क्या ऑर्डर ${target.orderCode} को तैयार चिह्नित करें?`
                    : `क्या ऑर्डर ${target.orderCode} स्वीकार करें?`,
                  isPackFlow
                    ? `Mark order ${target.orderCode} packed and ready?`
                    : `Accept order ${target.orderCode}?`
                );
                return;
              }

              setPendingConfirmation({
                title: isPackFlow
                  ? 'Which order is packed & ready?'
                  : 'Which order would you like to accept?',
                prompt: `You have ${eligible.length} matching orders. Please select one:`,
                options: eligible.slice(0, 4).map((ord) => ({
                  label: `#${ord.orderCode} (${ord.items?.length || 0} items · ₹${Math.round(
                    (ord.netPayoutPaise ?? ord.subtotalPaise) / 100
                  )})`,
                  onSelect: () => {
                    setPendingConfirmation(null);
                    void runRealOrderMutation(ord);
                  },
                })),
                onCancel: () => {
                  setPendingConfirmation(null);
                  setLastExecutedCommand({
                    ...parsed,
                    userFeedbackHi: 'कार्रवाई रद्द कर दी गई।',
                    userFeedbackEn: 'Action cancelled.',
                  });
                  speakLocalized('कार्रवाई रद्द कर दी गई।', 'Action cancelled.');
                },
              });
              speakLocalized(
                isPackFlow ? 'कौन सा ऑर्डर पैक हो गया है?' : 'कौन सा ऑर्डर स्वीकार करना है?',
                isPackFlow
                  ? 'Which order would you like to mark packed?'
                  : 'Which order would you like to accept?'
              );
            })
            .catch(() => {
              const failMsg = 'Could not load orders right now.';
              setLastExecutedCommand({
                ...parsed,
                action: 'UNKNOWN',
                userFeedbackEn: failMsg,
                userFeedbackHi: 'अभी ऑर्डर जानकारी लोड नहीं हो सकी।',
              });
              speakLocalized('अभी ऑर्डर जानकारी लोड नहीं हो सकी।', failMsg);
            });
          return;
        }
      }

      if (parsed.action === 'EARNINGS_CHECK') {
        const activeVendorId = useVendorAuthStore.getState().activeVendor?.id;
        applyCommandExecution(parsed);
        if (activeVendorId) {
          dusmintApi
            .getVendorEarnings(activeVendorId, 'today')
            .then((earnings) => {
              const netRs = Math.round(
                (earnings?.todayNetIncomePaise ?? earnings?.netPayoutPendingPaise ?? 0) / 100
              );
              const count = earnings?.todayDeliveredCount ?? earnings?.todayOrdersCount ?? 0;
              const enText = `Today's live earnings are ₹${netRs} across ${count} order(s).`;
              const hiText = `आज की कुल कमाई ₹${netRs} है (${count} ऑर्डर)।`;
              setLastExecutedCommand({
                ...parsed,
                userFeedbackEn: enText,
                userFeedbackHi: hiText,
              });
              speakLocalized(hiText, enText);
            })
            .catch(() => {
              speakLocalized('कमाई की जानकारी अभी उपलब्ध नहीं है।', 'Could not load earnings right now.');
            });
        }
        return;
      }

      // 2. Low-Impact Actions (Add/Subtract Stock, Price Update, In Stock) or UNKNOWN
      applyCommandExecution(parsed);
      speakLocalized(parsed.userFeedbackHi, parsed.userFeedbackEn);
    },
    [applyCommandExecution, speakLocalized]
  );

  // Handle successful interpreted spoken phrase -> hydrate stock if empty -> parse -> execute
  const handleSpokenSuccess = useCallback(
    async (spokenText: string) => {
      const clean = spokenText.trim();
      setTranscript(clean);
      stopSpeechRecognition();
      try {
        stopGoogleSpeech();
      } catch {}

      await ensureVendorStockLoaded();

      const parsed = parseVendorVoiceCommand(clean);
      executeCommand(parsed);
      setHasResult(true);

      const vid = useVendorAuthStore.getState().activeVendor?.id;
      void dusmintApi
        .logVendorVoiceCommand({
          vendorId: vid,
          spokenText: clean,
          action: parsed.action,
          matchedItemId: parsed.matchedStockId,
          wasSuccess: parsed.action !== 'UNKNOWN',
        })
        .catch(() => {});
    },
    [ensureVendorStockLoaded, executeCommand]
  );

  // Undo execution handler
  const handleUndo = () => {
    if (undoState) {
      try {
        Vibration.vibrate(20);
      } catch {}
      undoState();
      setUndoState(null);
      if (timerRef.current) clearInterval(timerRef.current);
      setLastExecutedCommand((prev) =>
        prev
          ? {
              ...prev,
              userFeedbackEn: 'Action reverted / undone successfully.',
              userFeedbackHi: 'पिछली कार्रवाई सफलतापूर्वक वापस ले ली गई।',
            }
          : null
      );
    }
  };

  // Safe Speech Event Listeners (fallback ExpoSpeechRecognition)
  useSafeSpeechEvent('result', (event) => {
    const rawResult = event?.results?.[0]?.transcript || '';
    if (event?.isFinal && rawResult.trim().length > 0) {
      void handleSpokenSuccess(rawResult.trim());
    }
  });

  useSafeSpeechEvent('error', (event) => {
    console.warn('SafeSpeech Error:', event?.error, event?.message);
    if (!hasResult) {
      onClose();
    }
  });

  // Start listening directly via Google Speech
  const startListeningProcess = useCallback(async () => {
    try {
      Vibration.vibrate(30);
    } catch {}

    // Prefetch stock in parallel while the user is speaking
    void ensureVendorStockLoaded();

    if (Platform.OS === 'android') {
      try {
        const hasPermission = await PermissionsAndroid.check(PermissionsAndroid.PERMISSIONS.RECORD_AUDIO);
        if (!hasPermission) {
          const granted = await PermissionsAndroid.request(
            PermissionsAndroid.PERMISSIONS.RECORD_AUDIO,
            {
              title: 'Microphone Permission',
              message: 'Dusmint Partner needs microphone access to listen to voice commands.',
              buttonPositive: 'Allow',
              buttonNegative: 'Cancel',
            }
          );
          if (granted !== PermissionsAndroid.RESULTS.GRANTED) {
            if (!hasResult) {
              onClose();
            }
            return;
          }
        }
      } catch (permErr) {
        console.warn('Microphone permission request error:', permErr);
      }
    }

    const langCode =
      selectedLanguage === 'en'
        ? 'en-IN'
        : selectedLanguage === 'mr'
        ? 'mr-IN'
        : selectedLanguage === 'gu'
        ? 'gu-IN'
        : 'hi-IN';
    const speechPrompt =
      selectedLanguage === 'en'
        ? 'Try: "Add 20 kg potato" or "Potato price 40"...'
        : 'बोलें: "20 किलो आलू ऐड करो" या "दुकान बंद करो"...';

    // 1. Try Native Android Google Speech Module
    try {
      const googleAvailable = await isGoogleSpeechAvailable();
      if (googleAvailable) {
        const result = await startGoogleSpeech(speechPrompt, langCode);
        if (result?.transcript && result.transcript.trim().length > 0) {
          await handleSpokenSuccess(result.transcript.trim());
          return;
        } else {
          if (!hasResult) {
            onClose();
          }
          return;
        }
      }
    } catch (err) {
      console.warn('GoogleSpeech invocation error:', err);
      if (!hasResult) {
        onClose();
      }
    }

    // 2. Try ExpoSpeechRecognition if present in custom build
    if (isSpeechRecognitionSupported()) {
      try {
        const granted = await requestSpeechPermissions();
        if (granted) {
          startSpeechRecognition({
            lang: langCode,
            interimResults: true,
            extraLanguages: ['en-IN', 'hi-IN'],
          });
          return;
        }
      } catch (e) {
        console.warn('Speech recognition error:', e);
      }
    }

    if (!hasResult) {
      onClose();
    }
  }, [ensureVendorStockLoaded, handleSpokenSuccess, hasResult, onClose, selectedLanguage]);

  // Trigger Google Mic when bottom navigation Speak button is tapped
  useEffect(() => {
    if (visible) {
      setTranscript('');
      setLastExecutedCommand(null);
      setPendingConfirmation(null);
      setUndoState(null);
      setRequiresRecharge(false);
      setHasResult(false);
      void startListeningProcess();
    } else {
      stopSpeechRecognition();
      stopSpeaking();
      try {
        stopGoogleSpeech();
      } catch {}
      setHasResult(false);
      if (timerRef.current) clearInterval(timerRef.current);
    }
    return () => {
      stopSpeechRecognition();
      stopSpeaking();
      try {
        stopGoogleSpeech();
      } catch {}
      if (timerRef.current) clearInterval(timerRef.current);
    };
  }, [visible]);

  const handleChipCommand = (phrase: string) => {
    setPendingConfirmation(null);
    setUndoState(null);
    setRequiresRecharge(false);
    if (timerRef.current) clearInterval(timerRef.current);
    void handleSpokenSuccess(phrase);
  };

  const handleSpeakAgain = () => {
    setPendingConfirmation(null);
    setUndoState(null);
    setRequiresRecharge(false);
    if (timerRef.current) clearInterval(timerRef.current);
    stopSpeaking();
    void startListeningProcess();
  };

  if (!visible || !hasResult) {
    return null;
  }

  const isWarningCard = Boolean(lastExecutedCommand?.action === 'UNKNOWN' || requiresRecharge);
  const displayFeedback =
    selectedLanguage === 'en'
      ? lastExecutedCommand?.userFeedbackEn || lastExecutedCommand?.userFeedbackHi
      : lastExecutedCommand?.userFeedbackHi || lastExecutedCommand?.userFeedbackEn;

  return (
    <Modal visible={visible && hasResult} transparent animationType="fade" statusBarTranslucent onRequestClose={onClose}>
      <StatusBar barStyle="light-content" backgroundColor="rgba(0, 0, 0, 0.45)" />
      <View style={styles.drawerBackdrop}>
        <TouchableOpacity style={StyleSheet.absoluteFill} activeOpacity={1} onPress={onClose} />

        <Animated.View
          style={[
            styles.resultDrawerSheet,
            {
              paddingBottom: Math.max(insets.bottom, 20) + 12,
              transform: [{ translateY: sheetSlideAnim }],
            },
          ]}
        >
          <View style={styles.sheetHandle} />

          <View style={styles.resultHeaderRow}>
            <View>
              <Text style={styles.resultTitle}>Command Summary</Text>
              <Text style={styles.resultSubTitle}>Voice Assistant</Text>
            </View>

            <TouchableOpacity
              style={styles.closeBtn}
              onPress={onClose}
              activeOpacity={0.7}
              hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
            >
              <Ionicons name="close" size={20} color="#64748B" />
            </TouchableOpacity>
          </View>

          <ScrollView
            showsVerticalScrollIndicator={false}
            bounces={false}
            style={{ flexGrow: 0 }}
            contentContainerStyle={{ paddingBottom: 4 }}
          >
            {/* 1. What was asked */}
            <View style={styles.askedSection}>
              <Text style={styles.sectionHeaderLabel}>WHAT YOU ASKED</Text>
              <View style={styles.askedQuoteCard}>
                <Ionicons name="chatbubble-ellipses-outline" size={18} color="#047A36" style={{ marginRight: 8, marginTop: 2 }} />
                <Text style={styles.askedQuoteText}>"{transcript}"</Text>
              </View>
            </View>

            {/* 2. What's been done / confirmation / error */}
            <View style={styles.doneSection}>
              <Text style={styles.sectionHeaderLabel}>
                {isWarningCard ? 'ATTENTION' : pendingConfirmation ? 'CONFIRM ACTION' : 'ACTION TAKEN'}
              </Text>

              {lastExecutedCommand && !pendingConfirmation ? (
                <View style={[styles.actionDoneCard, isWarningCard && styles.actionWarningCard]}>
                  <View style={styles.doneHeaderRow}>
                    <Ionicons
                      name={isWarningCard ? 'alert-circle' : 'checkmark-circle'}
                      size={22}
                      color={isWarningCard ? '#D97706' : '#047A36'}
                      style={{ marginRight: 10 }}
                    />
                    <View style={{ flex: 1 }}>
                      <Text style={styles.doneActionTitle}>{displayFeedback}</Text>
                      {lastExecutedCommand.matchedItemNameEn && !isWarningCard && (
                        <Text style={styles.doneActionEn}>
                          Item: {lastExecutedCommand.matchedItemNameEn}
                        </Text>
                      )}
                    </View>

                    {undoState && !isWarningCard && (
                      <TouchableOpacity style={styles.undoBtn} onPress={handleUndo} activeOpacity={0.8}>
                        <Ionicons name="arrow-undo" size={14} color="#DC2626" style={{ marginRight: 4 }} />
                        <Text style={styles.undoBtnText}>Undo ({undoTimerSeconds}s)</Text>
                      </TouchableOpacity>
                    )}
                  </View>

                  {requiresRecharge && onOpenRecharge && (
                    <TouchableOpacity
                      style={styles.rechargeCtaBtn}
                      activeOpacity={0.85}
                      onPress={onOpenRecharge}
                    >
                      <Ionicons name="flash" size={15} color="#FFFFFF" style={{ marginRight: 6 }} />
                      <Text style={styles.rechargeCtaText}>Go to Recharge</Text>
                    </TouchableOpacity>
                  )}

                  {undoState && !isWarningCard && (
                    <View style={styles.progressBarBg}>
                      <Animated.View
                        style={[
                          styles.progressBarFill,
                          {
                            width: undoProgressAnim.interpolate({
                              inputRange: [0, 1],
                              outputRange: ['0%', '100%'],
                            }),
                          },
                        ]}
                      />
                    </View>
                  )}
                </View>
              ) : pendingConfirmation ? (
                <View style={styles.confirmCard}>
                  <View style={styles.confirmHeaderRow}>
                    <Ionicons name="help-circle" size={22} color="#D97706" style={{ marginRight: 8 }} />
                    <Text style={styles.confirmTitle}>{pendingConfirmation.title}</Text>
                  </View>
                  <Text style={styles.confirmPrompt}>{pendingConfirmation.prompt}</Text>

                  {pendingConfirmation.options ? (
                    <View style={styles.optionsList}>
                      {pendingConfirmation.options.map((opt, i) => (
                        <TouchableOpacity
                          key={i}
                          style={styles.optionBtn}
                          onPress={opt.onSelect}
                          activeOpacity={0.8}
                        >
                          <Ionicons name="receipt-outline" size={16} color="#047A36" style={{ marginRight: 6 }} />
                          <Text style={styles.optionBtnText}>{opt.label}</Text>
                        </TouchableOpacity>
                      ))}
                      <TouchableOpacity
                        style={styles.cancelBtnWide}
                        onPress={pendingConfirmation.onCancel}
                        activeOpacity={0.8}
                      >
                        <Text style={styles.cancelBtnText}>✕ Cancel</Text>
                      </TouchableOpacity>
                    </View>
                  ) : (
                    <View style={styles.confirmActionRow}>
                      <TouchableOpacity
                        style={styles.cancelConfirmBtn}
                        onPress={pendingConfirmation.onCancel}
                        activeOpacity={0.8}
                      >
                        <Text style={styles.cancelConfirmBtnText}>✕ No</Text>
                      </TouchableOpacity>
                      <TouchableOpacity
                        style={styles.acceptConfirmBtn}
                        onPress={pendingConfirmation.onConfirm}
                        activeOpacity={0.8}
                      >
                        <Text style={styles.acceptConfirmBtnText}>
                          {pendingConfirmation.confirmLabel || '✓ Yes'}
                        </Text>
                      </TouchableOpacity>
                    </View>
                  )}
                </View>
              ) : null}
            </View>

            {/* 3. Quick Commands */}
            <View style={styles.chipsSectionResult}>
              <Text style={styles.chipsSectionLabel}>QUICK COMMANDS</Text>
              <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chipsRow}>
                {QUICK_COMMANDS.map((chip, idx) => (
                  <TouchableOpacity
                    key={idx}
                    style={styles.chipItem}
                    onPress={() => handleChipCommand(chip.text)}
                    activeOpacity={0.75}
                  >
                    <Text style={styles.chipText}>{chip.label}</Text>
                  </TouchableOpacity>
                ))}
              </ScrollView>
            </View>
          </ScrollView>

          {/* 4. Action Buttons */}
          <View style={styles.bottomActionRow}>
            <TouchableOpacity
              style={styles.speakAgainBtn}
              onPress={handleSpeakAgain}
              activeOpacity={0.85}
            >
              <Ionicons name="mic" size={18} color="#047A36" style={{ marginRight: 6 }} />
              <Text style={styles.speakAgainBtnText}>Speak Again</Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={styles.doneDismissBtn}
              onPress={onClose}
              activeOpacity={0.85}
            >
              <Text style={styles.doneDismissBtnText}>Done</Text>
            </TouchableOpacity>
          </View>
        </Animated.View>
      </View>
    </Modal>
  );
};

const styles = StyleSheet.create({
  drawerBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.45)',
    justifyContent: 'flex-end',
  },
  resultDrawerSheet: {
    backgroundColor: '#FFFFFF',
    borderTopLeftRadius: 28,
    borderTopRightRadius: 28,
    maxHeight: '86%',
    paddingTop: 10,
    paddingHorizontal: 20,
    paddingBottom: Platform.OS === 'ios' ? 34 : 22,
    shadowColor: '#000000',
    shadowOffset: { width: 0, height: -4 },
    shadowOpacity: 0.15,
    shadowRadius: 16,
    elevation: 12,
  },
  sheetHandle: {
    width: 40,
    height: 4,
    borderRadius: 2,
    backgroundColor: '#E2E8F0',
    alignSelf: 'center',
    marginBottom: 10,
  },
  resultHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 14,
  },
  resultTitle: {
    fontFamily: 'PlusJakartaSans-Medium',
    fontSize: 18,
    color: '#0F172A',
  },
  resultSubTitle: {
    fontSize: 12,
    fontFamily: 'PlusJakartaSans-Medium',
    color: '#64748B',
    marginTop: 1,
  },
  closeBtn: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: '#F1F5F9',
    alignItems: 'center',
    justifyContent: 'center',
  },
  askedSection: {
    marginBottom: 12,
  },
  sectionHeaderLabel: {
    fontSize: 11,
    fontFamily: 'PlusJakartaSans-Medium',
    color: '#64748B',
    letterSpacing: 0.5,
    marginBottom: 6,
  },
  askedQuoteCard: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    backgroundColor: '#F8FAFC',
    borderRadius: 12,
    padding: 12,
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  askedQuoteText: {
    flex: 1,
    fontFamily: 'PlusJakartaSans-Medium',
    fontSize: 15,
    color: '#0F172A',
    fontStyle: 'italic',
  },
  doneSection: {
    marginBottom: 14,
  },
  actionDoneCard: {
    backgroundColor: '#F0FDF4',
    borderWidth: 1.5,
    borderColor: '#86EFAC',
    borderRadius: 14,
    padding: 12,
  },
  actionWarningCard: {
    backgroundColor: '#FFFBEB',
    borderColor: '#FDE68A',
  },
  doneHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  doneActionTitle: {
    fontFamily: 'PlusJakartaSans-Medium',
    fontSize: 14.5,
    color: '#0F172A',
  },
  doneActionEn: {
    fontSize: 12,
    fontFamily: 'PlusJakartaSans-Medium',
    color: '#64748B',
    marginTop: 2,
  },
  rechargeCtaBtn: {
    marginTop: 10,
    backgroundColor: '#047A36',
    borderRadius: 10,
    paddingVertical: 9,
    paddingHorizontal: 14,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
  },
  rechargeCtaText: {
    fontFamily: 'PlusJakartaSans-SemiBold',
    fontSize: 13,
    color: '#FFFFFF',
  },
  undoBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#FEE2E2',
    borderWidth: 1,
    borderColor: '#FECACA',
    paddingHorizontal: 8,
    paddingVertical: 5,
    borderRadius: 8,
    marginLeft: 8,
  },
  undoBtnText: {
    fontFamily: 'PlusJakartaSans-Medium',
    fontSize: 11.5,
    color: '#DC2626',
  },
  progressBarBg: {
    height: 3,
    backgroundColor: '#DCFCE7',
    borderRadius: 2,
    marginTop: 10,
    overflow: 'hidden',
  },
  progressBarFill: {
    height: 3,
    backgroundColor: '#16A34A',
  },
  confirmCard: {
    backgroundColor: '#FFFBEB',
    borderWidth: 1.5,
    borderColor: '#FDE68A',
    borderRadius: 14,
    padding: 12,
  },
  confirmHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 4,
  },
  confirmTitle: {
    fontFamily: 'PlusJakartaSans-Medium',
    fontSize: 14,
    color: '#92400E',
  },
  confirmPrompt: {
    fontSize: 14,
    fontFamily: 'PlusJakartaSans-Medium',
    color: '#0F172A',
    marginBottom: 10,
    lineHeight: 20,
  },
  confirmActionRow: {
    flexDirection: 'row',
    gap: 8,
  },
  cancelConfirmBtn: {
    flex: 1,
    backgroundColor: '#FEE2E2',
    borderWidth: 1,
    borderColor: '#FECACA',
    borderRadius: 10,
    paddingVertical: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  cancelConfirmBtnText: {
    fontFamily: 'PlusJakartaSans-Medium',
    fontSize: 13,
    color: '#DC2626',
  },
  acceptConfirmBtn: {
    flex: 1.3,
    backgroundColor: '#047A36',
    borderRadius: 10,
    paddingVertical: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  acceptConfirmBtnText: {
    fontFamily: 'PlusJakartaSans-Medium',
    fontSize: 13,
    color: '#FFFFFF',
  },
  optionsList: {
    gap: 6,
  },
  optionBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#F0FDF4',
    borderWidth: 1,
    borderColor: '#BBF7D0',
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 9,
  },
  optionBtnText: {
    fontSize: 13,
    fontFamily: 'PlusJakartaSans-Medium',
    color: '#166534',
  },
  cancelBtnWide: {
    backgroundColor: '#F1F5F9',
    borderRadius: 10,
    paddingVertical: 8,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 2,
  },
  cancelBtnText: {
    fontSize: 12.5,
    fontFamily: 'PlusJakartaSans-Medium',
    color: '#64748B',
  },
  chipsSectionResult: {
    marginBottom: 14,
  },
  chipsSectionLabel: {
    fontSize: 11,
    fontFamily: 'PlusJakartaSans-Medium',
    color: '#94A3B8',
    letterSpacing: 0.5,
    marginBottom: 6,
  },
  chipsRow: {
    gap: 8,
    paddingVertical: 2,
  },
  chipItem: {
    backgroundColor: '#F1F5F9',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 16,
  },
  chipText: {
    fontFamily: 'PlusJakartaSans-Medium',
    fontSize: 12,
    color: '#334155',
  },
  bottomActionRow: {
    flexDirection: 'row',
    gap: 10,
  },
  speakAgainBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#F0FDF4',
    borderWidth: 1.5,
    borderColor: '#86EFAC',
    borderRadius: 12,
    paddingVertical: 11,
  },
  speakAgainBtnText: {
    fontFamily: 'PlusJakartaSans-Medium',
    fontSize: 13,
    color: '#047A36',
  },
  doneDismissBtn: {
    flex: 1,
    backgroundColor: '#047A36',
    borderRadius: 12,
    paddingVertical: 11,
    alignItems: 'center',
    justifyContent: 'center',
  },
  doneDismissBtnText: {
    fontFamily: 'PlusJakartaSans-Medium',
    fontSize: 13,
    color: '#FFFFFF',
  },
});
