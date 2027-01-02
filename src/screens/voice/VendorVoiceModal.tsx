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
  TextInput,
  Image,
  ActivityIndicator,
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
  NewItemVoiceDraft,
  formatStockQuantityLabel,
  extractFollowUpPriceRupees,
  isUnitBasedItem,
} from '../../services/vendorVoiceCommandParser';
import { buildSuggestedPriceChips } from '../../data/produceCatalog';
import { useKeyboardHeight } from '../../components/KeyboardAwareScrollView';
import { VendorStockItem } from '../../api-client/types';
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

interface PendingNewItemState {
  nameEn: string;
  nameHi: string;
  category: NewItemVoiceDraft['category'];
  unit: string;
  photoUrl?: string;
  stockKg: number;
  stockGrams: number;
  priceText: string;
  suggestedPriceRupees: number;
  isCustomName?: boolean;
  priceError?: string | null;
  parsedCommand: ParsedVendorCommand;
}

const VOICE_UNIT_OPTIONS = ['1 kg', '500 g', '250 g', '100 g', '1 pc', '1 dozen', '500 ml', '1 L'];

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
  const keyboardHeight = useKeyboardHeight();
  const [hasResult, setHasResult] = useState(false);
  const [transcript, setTranscript] = useState('');
  const [lastExecutedCommand, setLastExecutedCommand] = useState<ParsedVendorCommand | null>(null);
  const [pendingConfirmation, setPendingConfirmation] = useState<PendingConfirmation | null>(null);
  const [pendingNewItem, setPendingNewItem] = useState<PendingNewItemState | null>(null);
  const [isSavingNewItem, setIsSavingNewItem] = useState(false);
  const [undoState, setUndoState] = useState<(() => void) | null>(null);
  const [undoTimerSeconds, setUndoTimerSeconds] = useState(5);
  const [requiresRecharge, setRequiresRecharge] = useState(false);

  const pendingNewItemRef = useRef<PendingNewItemState | null>(null);
  pendingNewItemRef.current = pendingNewItem;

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
            const prevPriceRupees = prevItem ? Math.round((prevItem.pricePaise || 0) / 100) : undefined;

            const res = stockStore.updateStockDelta(targetId, parsed.deltaKg, parsed.deltaGrams);
            if (res) {
              const nextKg = res.item.stockKg ?? res.newKg;
              const nextG = res.item.stockGrams ?? 0;
              const qtyLabel = formatStockQuantityLabel(nextKg, nextG, res.item.unit);

              const hasCompoundPrice =
                parsed.action === 'ADD_STOCK' &&
                typeof parsed.newPriceRupees === 'number' &&
                parsed.newPriceRupees > 0;
              if (hasCompoundPrice && parsed.newPriceRupees) {
                stockStore.updateItemPrice(targetId, parsed.newPriceRupees);
              }

              setLastExecutedCommand({
                ...parsed,
                userFeedbackHi: hasCompoundPrice
                  ? `${res.item.nameEn} अब ${qtyLabel} और रेट ₹${parsed.newPriceRupees} है।`
                  : `${res.item.nameEn} अब ${qtyLabel} है।`,
                userFeedbackEn: hasCompoundPrice
                  ? `${res.item.nameEn} updated to ${qtyLabel} at ₹${parsed.newPriceRupees}.`
                  : `${res.item.nameEn} stock is now ${qtyLabel}.`,
              });

              dusmintApi
                .updateVendorStock(targetId, {
                  stockKg: nextKg,
                  stockGrams: nextG,
                  inStock: res.item.isInStock,
                  ...(hasCompoundPrice && parsed.newPriceRupees ? { price: parsed.newPriceRupees } : {}),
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
                  if (hasCompoundPrice && prevPriceRupees && prevPriceRupees > 0) {
                    stockStore.updateItemPrice(targetId, prevPriceRupees);
                  }
                }
                dusmintApi
                  .updateVendorStock(targetId, {
                    stockKg: prevKg,
                    stockGrams: prevGrams,
                    inStock: prevInStock,
                    ...(hasCompoundPrice && prevPriceRupees ? { price: prevPriceRupees } : {}),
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

  // Confirm & persist a brand-new unlisted item triggered via voice
  const handleConfirmNewItem = useCallback(async () => {
    const draft = pendingNewItemRef.current;
    if (!draft || isSavingNewItem) return;

    const cleanName = draft.nameEn.trim();
    if (!cleanName) {
      setPendingNewItem((prev) =>
        prev ? { ...prev, priceError: 'Please enter an item name.' } : null
      );
      return;
    }

    const parsedPrice = Number(draft.priceText);
    if (!draft.priceText.trim() || !Number.isFinite(parsedPrice) || parsedPrice <= 0) {
      setPendingNewItem((prev) =>
        prev
          ? {
              ...prev,
              priceError:
                selectedLanguage === 'en'
                  ? 'Tap a rate above or enter selling price (₹).'
                  : 'ऊपर से रेट चुनें या बिक्री रेट (₹) लिखें।',
            }
          : null
      );
      return;
    }

    setIsSavingNewItem(true);
    try {
      Vibration.vibrate(25);
    } catch {}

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

    if (!vendorId) {
      setIsSavingNewItem(false);
      setPendingNewItem((prev) =>
        prev ? { ...prev, priceError: 'Shop profile still loading. Please try again.' } : null
      );
      return;
    }

    const pricePaise = Math.round(parsedPrice * 100);
    const isCount = isUnitBasedItem(draft.unit);
    const finalKg = Math.max(0, draft.stockKg);
    const finalGrams = isCount ? 0 : Math.max(0, draft.stockGrams);
    const tempId = `voice-item-${Date.now()}`;

    const optimisticItem: VendorStockItem = {
      id: tempId,
      nameEn: cleanName,
      nameHi: draft.nameHi || cleanName,
      category: draft.category,
      unit: draft.unit,
      pricePaise,
      mrpPaise: Math.round(pricePaise * 1.15),
      isInStock: finalKg > 0 || finalGrams > 0,
      photoUrl: draft.photoUrl,
      stockKg: finalKg,
      stockGrams: finalGrams,
    };

    const stockStore = useVendorStockStore.getState();
    stockStore.addItem(optimisticItem);

    try {
      const res = await dusmintApi.addVendorStock(vendorId, {
        nameEn: optimisticItem.nameEn,
        nameHi: optimisticItem.nameHi,
        category: optimisticItem.category,
        unit: optimisticItem.unit,
        pricePaise: optimisticItem.pricePaise,
        mrpPaise: optimisticItem.mrpPaise,
        isInStock: optimisticItem.isInStock,
        photoUrl: optimisticItem.photoUrl,
        stockKg: optimisticItem.stockKg,
        stockGrams: optimisticItem.stockGrams,
      });

      const savedId = res?.item?.id || tempId;
      if (res?.item?.id) {
        const realId = res.item.id;
        useVendorStockStore.getState().setItems((prev) => {
          const alreadyHasReal = prev.some((it) => it.id === realId);
          if (alreadyHasReal) {
            return prev
              .filter((it) => it.id !== tempId)
              .map((it) => (it.id === realId ? { ...it, ...res.item!, id: realId } : it));
          }
          return prev.map((it) => (it.id === tempId ? { ...it, ...res.item!, id: realId } : it));
        });
      }

      const qtyLabel = formatStockQuantityLabel(finalKg, finalGrams, draft.unit);
      const doneEn = `Added ${cleanName} (${qtyLabel} · ₹${parsedPrice}/${draft.unit}) to your shop.`;
      const doneHi = `${draft.nameHi || cleanName} (${qtyLabel} · ₹${parsedPrice}/${draft.unit}) आपकी दुकान में जुड़ गया है।`;

      setPendingNewItem(null);
      setLastExecutedCommand({
        ...draft.parsedCommand,
        matchedStockId: savedId,
        matchedItemNameEn: cleanName,
        matchedItemUnit: draft.unit,
        newPriceRupees: parsedPrice,
        userFeedbackEn: doneEn,
        userFeedbackHi: doneHi,
      });
      speakLocalized(doneHi, doneEn);

      startUndoCountdown(() => {
        useVendorStockStore.getState().setItems((prev) =>
          prev.filter((it) => it.id !== savedId && it.id !== tempId)
        );
        if (savedId && !savedId.startsWith('voice-item-')) {
          dusmintApi.deleteVendorStock(savedId).catch(() => {});
        }
      });
    } catch {
      useVendorStockStore.getState().setItems((prev) => prev.filter((it) => it.id !== tempId));
      setPendingNewItem((prev) =>
        prev
          ? {
              ...prev,
              priceError:
                selectedLanguage === 'en'
                  ? 'Could not save item to server. Check connection and try again.'
                  : 'आइटम सेव नहीं हो सका। इंटरनेट जांचें और फिर कोशिश करें।',
            }
          : null
      );
    } finally {
      setIsSavingNewItem(false);
    }
  }, [isSavingNewItem, selectedLanguage, speakLocalized, startUndoCountdown]);

  // Command handler separating high-impact confirmation from low-impact undo-only
  const executeCommand = useCallback(
    (parsed: ParsedVendorCommand) => {
      // 0. Unlisted Produce -> Minimal inline Set-Price & Add flow (no navigating away)
      if (parsed.action === 'CREATE_NEW_ITEM' && parsed.newItemDraft) {
        const draft = parsed.newItemDraft;
        setPendingConfirmation(null);
        setLastExecutedCommand(null);
        setUndoState(null);
        setRequiresRecharge(false);
        if (timerRef.current) clearInterval(timerRef.current);

        setPendingNewItem({
          nameEn: draft.nameEn,
          nameHi: draft.nameHi,
          category: draft.category,
          unit: draft.unit,
          photoUrl: draft.photoUrl,
          stockKg: draft.stockKg,
          stockGrams: draft.stockGrams,
          priceText: parsed.newPriceRupees ? String(parsed.newPriceRupees) : '',
          suggestedPriceRupees: draft.suggestedPriceRupees,
          isCustomName: draft.isCustomName,
          priceError: null,
          parsedCommand: parsed,
        });

        const qtyLabel = formatStockQuantityLabel(draft.stockKg, draft.stockGrams, draft.unit);
        if (parsed.newPriceRupees) {
          speakLocalized(
            `${draft.nameHi}, ${qtyLabel}, ₹${parsed.newPriceRupees}। जोड़ने के लिए Add दबाएं।`,
            `${draft.nameEn}, ${qtyLabel} at ₹${parsed.newPriceRupees}. Tap Add to Shop.`
          );
        } else {
          speakLocalized(
            `${draft.nameHi} अभी आपकी दुकान में नहीं है। ${qtyLabel} जोड़ने के लिए रेट चुनें या बोलें।`,
            `${draft.nameEn} isn't in your shop yet. Pick or speak a price to add ${qtyLabel}.`
          );
        }
        return;
      }

      setPendingNewItem(null);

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

      // Hands-free follow-up: if we're waiting for a new item's price and the vendor simply spoke
      // a price ("30", "30 rupaye", "tees rupaye kilo"), fill it directly into the pending card!
      if (pendingNewItemRef.current) {
        const followUpPrice = extractFollowUpPriceRupees(clean);
        if (followUpPrice) {
          const item = pendingNewItemRef.current;
          setPendingNewItem((prev) =>
            prev ? { ...prev, priceText: String(followUpPrice), priceError: null } : null
          );
          setHasResult(true);
          speakLocalized(
            `${item.nameHi} का रेट ₹${followUpPrice} सेट किया गया। जोड़ने के लिए Add दबाएं।`,
            `Price ₹${followUpPrice} set for ${item.nameEn}. Tap Add to Shop.`
          );
          return;
        }
      }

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
    [ensureVendorStockLoaded, executeCommand, speakLocalized]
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

    const langCode = selectedLanguage === 'en' ? 'en-IN' : 'hi-IN';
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
      setPendingNewItem(null);
      setIsSavingNewItem(false);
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
    setPendingNewItem(null);
    setUndoState(null);
    setRequiresRecharge(false);
    if (timerRef.current) clearInterval(timerRef.current);
    void handleSpokenSuccess(phrase);
  };

  const handleSpeakAgain = () => {
    setPendingConfirmation(null);
    // Keep pendingNewItem active when waiting for price so vendor can simply speak "30 rupaye"!
    setUndoState(null);
    setRequiresRecharge(false);
    if (timerRef.current) clearInterval(timerRef.current);
    stopSpeaking();
    void startListeningProcess();
  };

  if (!visible || !hasResult) {
    return null;
  }

  const isWarningCard = Boolean(
    lastExecutedCommand?.action === 'UNKNOWN' ||
      lastExecutedCommand?.action === 'ITEM_NOT_IN_STOCK' ||
      requiresRecharge
  );
  const displayFeedback =
    selectedLanguage === 'en'
      ? lastExecutedCommand?.userFeedbackEn || lastExecutedCommand?.userFeedbackHi
      : lastExecutedCommand?.userFeedbackHi || lastExecutedCommand?.userFeedbackEn;

  const suggestedPriceChips = pendingNewItem
    ? buildSuggestedPriceChips(pendingNewItem.suggestedPriceRupees)
    : [];

  return (
    <Modal visible={visible && hasResult} transparent animationType="fade" statusBarTranslucent onRequestClose={onClose}>
      <StatusBar barStyle="light-content" backgroundColor="rgba(0, 0, 0, 0.45)" />
      <View style={styles.drawerBackdrop}>
        <TouchableOpacity style={StyleSheet.absoluteFill} activeOpacity={1} onPress={onClose} />

        <Animated.View
          style={[
            styles.resultDrawerSheet,
            {
              paddingBottom:
                keyboardHeight > 0
                  ? keyboardHeight + 12
                  : Math.max(insets.bottom, 20) + 12,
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
            keyboardShouldPersistTaps="handled"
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

            {/* 2. What's been done / new unlisted item / confirmation / error */}
            <View style={styles.doneSection}>
              <Text style={styles.sectionHeaderLabel}>
                {pendingNewItem
                  ? pendingNewItem.priceText
                    ? 'ADD NEW ITEM TO SHOP'
                    : 'SET PRICE TO ADD ITEM'
                  : isWarningCard
                  ? 'ATTENTION'
                  : pendingConfirmation
                  ? 'CONFIRM ACTION'
                  : 'ACTION TAKEN'}
              </Text>

              {pendingNewItem ? (
                <View style={styles.newItemCard}>
                  {/* Item Snapshot + Inline Stock Stepper */}
                  <View style={styles.newItemHeaderRow}>
                    {pendingNewItem.photoUrl ? (
                      <Image
                        source={{ uri: pendingNewItem.photoUrl }}
                        style={styles.newItemThumb}
                        resizeMode="cover"
                      />
                    ) : (
                      <View style={styles.newItemThumbPlaceholder}>
                        <Ionicons name="basket-outline" size={20} color="#047A36" />
                      </View>
                    )}

                    <View style={{ flex: 1, marginLeft: 10 }}>
                      {pendingNewItem.isCustomName ? (
                        <TextInput
                          style={styles.newItemNameInput}
                          value={pendingNewItem.nameEn}
                          onChangeText={(txt) =>
                            setPendingNewItem((prev) =>
                              prev ? { ...prev, nameEn: txt, nameHi: txt, priceError: null } : null
                            )
                          }
                          placeholder="Item name"
                          placeholderTextColor="#94A3B8"
                        />
                      ) : (
                        <Text style={styles.newItemName} numberOfLines={1}>
                          {pendingNewItem.nameEn}
                          {pendingNewItem.nameHi && pendingNewItem.nameHi !== pendingNewItem.nameEn
                            ? ` (${pendingNewItem.nameHi})`
                            : ''}
                        </Text>
                      )}
                      <Text style={styles.newItemSub}>
                        {pendingNewItem.category} • Not in shop yet
                      </Text>
                    </View>

                    {/* Compact Stock Stepper Pill */}
                    <View style={styles.newItemStockPill}>
                      <TouchableOpacity
                        style={styles.newItemStepBtn}
                        onPress={() =>
                          setPendingNewItem((prev) => {
                            if (!prev) return null;
                            if (prev.stockKg > 1) return { ...prev, stockKg: prev.stockKg - 1 };
                            if (prev.stockKg === 1 && prev.stockGrams > 0) return { ...prev, stockKg: 0 };
                            if (prev.stockKg === 0 && prev.stockGrams > 100) {
                              return { ...prev, stockGrams: prev.stockGrams - 100 };
                            }
                            return prev;
                          })
                        }
                        hitSlop={{ top: 6, bottom: 6, left: 6, right: 4 }}
                      >
                        <Ionicons name="remove" size={13} color="#047A36" />
                      </TouchableOpacity>
                      <Text style={styles.newItemStockText}>
                        {formatStockQuantityLabel(
                          pendingNewItem.stockKg,
                          pendingNewItem.stockGrams,
                          pendingNewItem.unit
                        )}
                      </Text>
                      <TouchableOpacity
                        style={styles.newItemStepBtn}
                        onPress={() =>
                          setPendingNewItem((prev) =>
                            prev ? { ...prev, stockKg: prev.stockKg + 1 } : null
                          )
                        }
                        hitSlop={{ top: 6, bottom: 6, left: 4, right: 6 }}
                      >
                        <Ionicons name="add" size={13} color="#047A36" />
                      </TouchableOpacity>
                    </View>
                  </View>

                  {/* 1-Tap Suggested Market Price Chips */}
                  <View style={styles.priceQuickRow}>
                    <Text style={styles.miniFieldLabel}>
                      {selectedLanguage === 'en' ? 'Quick Rate:' : 'रेट चुनें:'}
                    </Text>
                    <View style={styles.priceChipsWrap}>
                      {suggestedPriceChips.map((amt) => {
                        const isSelected = pendingNewItem.priceText === String(amt);
                        return (
                          <TouchableOpacity
                            key={amt}
                            style={[
                              styles.priceQuickChip,
                              isSelected && styles.priceQuickChipActive,
                            ]}
                            onPress={() => {
                              try {
                                Vibration.vibrate(15);
                              } catch {}
                              setPendingNewItem((prev) =>
                                prev ? { ...prev, priceText: String(amt), priceError: null } : null
                              );
                            }}
                            activeOpacity={0.75}
                          >
                            <Text
                              style={[
                                styles.priceQuickChipText,
                                isSelected && styles.priceQuickChipTextActive,
                              ]}
                            >
                              ₹{amt}
                            </Text>
                          </TouchableOpacity>
                        );
                      })}
                    </View>
                  </View>

                  {/* Compact Numeric Price Input + Unit Selector */}
                  <View style={styles.priceAndUnitRow}>
                    <View style={styles.inlinePriceInputBox}>
                      <Text style={styles.inlineRupeePrefix}>₹</Text>
                      <TextInput
                        style={styles.inlinePriceInput}
                        value={pendingNewItem.priceText}
                        onChangeText={(txt) =>
                          setPendingNewItem((prev) =>
                            prev
                              ? {
                                  ...prev,
                                  priceText: txt.replace(/[^0-9.]/g, ''),
                                  priceError: null,
                                }
                              : null
                          )
                        }
                        placeholder={String(pendingNewItem.suggestedPriceRupees)}
                        placeholderTextColor="#94A3B8"
                        keyboardType="numeric"
                        maxLength={5}
                      />
                      <Text style={styles.inlineUnitSuffix}>/{pendingNewItem.unit}</Text>
                    </View>

                    <ScrollView
                      horizontal
                      showsHorizontalScrollIndicator={false}
                      keyboardShouldPersistTaps="handled"
                      contentContainerStyle={styles.unitChipsScroll}
                    >
                      {VOICE_UNIT_OPTIONS.map((u) => {
                        const active = pendingNewItem.unit === u;
                        return (
                          <TouchableOpacity
                            key={u}
                            style={[styles.voiceUnitChip, active && styles.voiceUnitChipActive]}
                            onPress={() =>
                              setPendingNewItem((prev) => (prev ? { ...prev, unit: u } : null))
                            }
                            activeOpacity={0.75}
                          >
                            <Text
                              style={[
                                styles.voiceUnitChipText,
                                active && styles.voiceUnitChipTextActive,
                              ]}
                            >
                              {u}
                            </Text>
                          </TouchableOpacity>
                        );
                      })}
                    </ScrollView>
                  </View>

                  {pendingNewItem.priceError ? (
                    <Text style={styles.newItemErrorText}>{pendingNewItem.priceError}</Text>
                  ) : null}

                  {/* Minimal 1-Tap Confirm / Cancel Row */}
                  <View style={styles.confirmActionRow}>
                    <TouchableOpacity
                      style={styles.cancelConfirmBtn}
                      onPress={() => {
                        setPendingNewItem(null);
                        setLastExecutedCommand({
                          ...pendingNewItem.parsedCommand,
                          action: 'UNKNOWN',
                          userFeedbackEn: 'Cancelled adding new item.',
                          userFeedbackHi: 'नया आइटम जोड़ना रद्द कर दिया गया।',
                        });
                      }}
                      disabled={isSavingNewItem}
                      activeOpacity={0.8}
                    >
                      <Text style={styles.cancelConfirmBtnText}>✕ Cancel</Text>
                    </TouchableOpacity>
                    <TouchableOpacity
                      style={[styles.acceptConfirmBtn, isSavingNewItem && { opacity: 0.7 }]}
                      onPress={handleConfirmNewItem}
                      disabled={isSavingNewItem}
                      activeOpacity={0.85}
                    >
                      {isSavingNewItem ? (
                        <ActivityIndicator size="small" color="#FFFFFF" />
                      ) : (
                        <Text style={styles.acceptConfirmBtnText}>✓ Add to Shop</Text>
                      )}
                    </TouchableOpacity>
                  </View>
                </View>
              ) : lastExecutedCommand && !pendingConfirmation ? (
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

            {/* 3. Quick Commands (hidden while inline new-item price card is active to keep sheet compact) */}
            {!pendingNewItem && (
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
            )}
          </ScrollView>

          {/* 4. Action Buttons */}
          <View style={styles.bottomActionRow}>
            <TouchableOpacity
              style={styles.speakAgainBtn}
              onPress={handleSpeakAgain}
              activeOpacity={0.85}
            >
              <Ionicons name="mic" size={18} color="#047A36" style={{ marginRight: 6 }} />
              <Text style={styles.speakAgainBtnText}>
                {pendingNewItem && !pendingNewItem.priceText ? 'Speak Price' : 'Speak Again'}
              </Text>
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
    lineHeight: 16,
    includeFontPadding: false,
    textAlignVertical: 'center',
    color: '#FFFFFF',
  },
  undoBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#FEE2E2',
    borderWidth: 1,
    borderColor: '#FECACA',
    paddingHorizontal: 8,
    paddingVertical: 5,
    borderRadius: 8,
    marginLeft: 8,
    flexShrink: 0,
  },
  undoBtnText: {
    fontFamily: 'PlusJakartaSans-Medium',
    fontSize: 11.5,
    lineHeight: 14,
    includeFontPadding: false,
    textAlignVertical: 'center',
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
    lineHeight: 18,
    includeFontPadding: false,
    textAlignVertical: 'center',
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
    lineHeight: 16,
    includeFontPadding: false,
    textAlignVertical: 'center',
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
    lineHeight: 16,
    includeFontPadding: false,
    textAlignVertical: 'center',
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
    lineHeight: 17,
    includeFontPadding: false,
    textAlignVertical: 'center',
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
    lineHeight: 16,
    includeFontPadding: false,
    textAlignVertical: 'center',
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
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },
  chipText: {
    fontFamily: 'PlusJakartaSans-Medium',
    fontSize: 12,
    lineHeight: 15,
    includeFontPadding: false,
    textAlignVertical: 'center',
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
    lineHeight: 16,
    includeFontPadding: false,
    textAlignVertical: 'center',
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
    lineHeight: 16,
    includeFontPadding: false,
    textAlignVertical: 'center',
    color: '#FFFFFF',
  },
  newItemCard: {
    backgroundColor: '#F8FAFC',
    borderWidth: 1.5,
    borderColor: '#BBF7D0',
    borderRadius: 16,
    padding: 12,
    gap: 10,
  },
  newItemHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  newItemThumb: {
    width: 42,
    height: 42,
    borderRadius: 10,
    backgroundColor: '#E2E8F0',
  },
  newItemThumbPlaceholder: {
    width: 42,
    height: 42,
    borderRadius: 10,
    backgroundColor: '#DCFCE7',
    alignItems: 'center',
    justifyContent: 'center',
  },
  newItemName: {
    fontFamily: 'PlusJakartaSans-SemiBold',
    fontSize: 14.5,
    color: '#0F172A',
  },
  newItemNameInput: {
    fontFamily: 'PlusJakartaSans-SemiBold',
    fontSize: 14,
    color: '#0F172A',
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#CBD5E1',
    borderRadius: 8,
    paddingHorizontal: 8,
    paddingVertical: 3,
  },
  newItemSub: {
    fontFamily: 'PlusJakartaSans-Medium',
    fontSize: 11.5,
    color: '#64748B',
    marginTop: 1,
  },
  newItemStockPill: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#F0FDF4',
    borderWidth: 1,
    borderColor: '#86EFAC',
    borderRadius: 10,
    paddingHorizontal: 6,
    paddingVertical: 4,
    gap: 6,
    marginLeft: 8,
  },
  newItemStepBtn: {
    width: 20,
    height: 20,
    borderRadius: 6,
    backgroundColor: '#DCFCE7',
    alignItems: 'center',
    justifyContent: 'center',
  },
  newItemStockText: {
    fontFamily: 'PlusJakartaSans-SemiBold',
    fontSize: 12,
    lineHeight: 15,
    includeFontPadding: false,
    textAlignVertical: 'center',
    color: '#166534',
  },
  priceQuickRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  miniFieldLabel: {
    fontFamily: 'PlusJakartaSans-Medium',
    fontSize: 12,
    color: '#475569',
  },
  priceChipsWrap: {
    flex: 1,
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
  },
  priceQuickChip: {
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 8,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#CBD5E1',
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },
  priceQuickChipActive: {
    backgroundColor: '#047A36',
    borderColor: '#047A36',
  },
  priceQuickChipText: {
    fontFamily: 'PlusJakartaSans-SemiBold',
    fontSize: 12.5,
    lineHeight: 15,
    includeFontPadding: false,
    textAlignVertical: 'center',
    color: '#0F172A',
  },
  priceQuickChipTextActive: {
    color: '#FFFFFF',
  },
  priceAndUnitRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  inlinePriceInputBox: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#FFFFFF',
    borderWidth: 1.5,
    borderColor: '#CBD5E1',
    borderRadius: 10,
    paddingHorizontal: 10,
    height: 40,
    minWidth: 112,
  },
  inlineRupeePrefix: {
    fontFamily: 'PlusJakartaSans-SemiBold',
    fontSize: 15,
    lineHeight: 19,
    includeFontPadding: false,
    textAlignVertical: 'center',
    color: '#0F172A',
    marginRight: 3,
  },
  inlinePriceInput: {
    fontFamily: 'PlusJakartaSans-SemiBold',
    fontSize: 15,
    includeFontPadding: false,
    textAlignVertical: 'center',
    color: '#0F172A',
    minWidth: 36,
    paddingVertical: 0,
  },
  inlineUnitSuffix: {
    fontFamily: 'PlusJakartaSans-Medium',
    fontSize: 11.5,
    lineHeight: 15,
    includeFontPadding: false,
    textAlignVertical: 'center',
    color: '#64748B',
    marginLeft: 2,
  },
  unitChipsScroll: {
    gap: 6,
    paddingVertical: 2,
  },
  voiceUnitChip: {
    paddingHorizontal: 9,
    paddingVertical: 7,
    borderRadius: 8,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },
  voiceUnitChipActive: {
    backgroundColor: '#DCFCE7',
    borderColor: '#047A36',
  },
  voiceUnitChipText: {
    fontFamily: 'PlusJakartaSans-Medium',
    fontSize: 11.5,
    lineHeight: 14,
    includeFontPadding: false,
    textAlignVertical: 'center',
    color: '#475569',
  },
  voiceUnitChipTextActive: {
    color: '#047A36',
    fontFamily: 'PlusJakartaSans-SemiBold',
  },
  newItemErrorText: {
    fontFamily: 'PlusJakartaSans-Medium',
    fontSize: 12,
    color: '#DC2626',
    marginTop: -4,
  },
});
