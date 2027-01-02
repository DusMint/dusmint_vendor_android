import React, { useState, useMemo, useEffect } from 'react';
import {
  View,
  Text,
  StyleSheet,
  Modal,
  ScrollView,
  TextInput,
  TouchableOpacity,
  Image,
  KeyboardAvoidingView,
  Platform,
  Alert,
  Vibration,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import * as ImagePicker from 'expo-image-picker';
import { Ionicons } from '@expo/vector-icons';
import { VendorStockItem } from '../../../api-client/types';

export type ProductCategory = 'Vegetables' | 'Fruits' | 'Meat' | 'Dairy';

interface PreSeededProduct {
  id: string;
  name: string;
  keywords: string[];
  category: ProductCategory;
  defaultUnit: string;
  defaultPrice: number;
  photoUrl: string;
}

const PRE_SEEDED_PRODUCTS: PreSeededProduct[] = [
  // Vegetables
  {
    id: 'veg-tomato',
    name: 'Tomato',
    keywords: ['tomato', 'tomatoes', 'tamatar'],
    category: 'Vegetables',
    defaultUnit: '1 kg',
    defaultPrice: 35,
    photoUrl: 'https://images.unsplash.com/photo-1592924357228-91a4daadcfea?w=200&q=80',
  },
  {
    id: 'veg-onion',
    name: 'Onion',
    keywords: ['onion', 'onions', 'pyaz', 'pyaj'],
    category: 'Vegetables',
    defaultUnit: '1 kg',
    defaultPrice: 38,
    photoUrl: 'https://images.unsplash.com/photo-1618512496248-a07fe83aa8cb?w=200&q=80',
  },
  {
    id: 'veg-potato',
    name: 'Potato',
    keywords: ['potato', 'potatoes', 'aloo', 'alu'],
    category: 'Vegetables',
    defaultUnit: '1 kg',
    defaultPrice: 25,
    photoUrl: 'https://images.unsplash.com/photo-1518977676601-b53f82aba655?w=200&q=80',
  },
  {
    id: 'veg-spinach',
    name: 'Spinach',
    keywords: ['spinach', 'palak', 'saag'],
    category: 'Vegetables',
    defaultUnit: '250 g',
    defaultPrice: 20,
    photoUrl: 'https://images.unsplash.com/photo-1576045057995-568f588f82fb?w=200&q=80',
  },
  {
    id: 'veg-cauliflower',
    name: 'Cauliflower',
    keywords: ['cauliflower', 'gobhi', 'gobi', 'phool gobhi'],
    category: 'Vegetables',
    defaultUnit: '1 pc',
    defaultPrice: 30,
    photoUrl: 'https://images.unsplash.com/photo-1568584711075-3d021a7c3ca3?w=200&q=80',
  },
  {
    id: 'veg-carrot',
    name: 'Carrot',
    keywords: ['carrot', 'carrots', 'gajar'],
    category: 'Vegetables',
    defaultUnit: '500 g',
    defaultPrice: 25,
    photoUrl: 'https://images.unsplash.com/photo-1598170845058-32b9d6a5c317?w=200&q=80',
  },
  {
    id: 'veg-chilli',
    name: 'Green Chilli',
    keywords: ['chilli', 'chillies', 'chili', 'mirch', 'mirchi'],
    category: 'Vegetables',
    defaultUnit: '100 g',
    defaultPrice: 12,
    photoUrl: 'https://images.unsplash.com/photo-1588252303782-cb80119abd6d?w=200&q=80',
  },
  {
    id: 'veg-coriander',
    name: 'Coriander',
    keywords: ['coriander', 'dhania', 'dhaniya'],
    category: 'Vegetables',
    defaultUnit: '100 g',
    defaultPrice: 12,
    photoUrl: 'https://images.unsplash.com/photo-1608686207856-001b95cf60ca?w=200&q=80',
  },
  {
    id: 'veg-capsicum',
    name: 'Capsicum',
    keywords: ['capsicum', 'shimla mirch', 'bell pepper'],
    category: 'Vegetables',
    defaultUnit: '500 g',
    defaultPrice: 35,
    photoUrl: 'https://images.unsplash.com/photo-1563565375-f3fdfdbefa83?w=200&q=80',
  },
  {
    id: 'veg-lauki',
    name: 'Bottle Gourd',
    keywords: ['bottle gourd', 'lauki', 'ghiya', 'dudhi'],
    category: 'Vegetables',
    defaultUnit: '1 pc',
    defaultPrice: 32,
    photoUrl: 'https://images.unsplash.com/photo-1590779033100-9f60a05a013d?w=200&q=80',
  },

  // Fruits
  {
    id: 'fruit-apple',
    name: 'Apple',
    keywords: ['apple', 'apples', 'seb', 'sev'],
    category: 'Fruits',
    defaultUnit: '1 kg',
    defaultPrice: 140,
    photoUrl: 'https://images.unsplash.com/photo-1560806887-1e4cd0b6cbd6?w=200&q=80',
  },
  {
    id: 'fruit-banana',
    name: 'Banana',
    keywords: ['banana', 'bananas', 'kela'],
    category: 'Fruits',
    defaultUnit: '1 dozen',
    defaultPrice: 45,
    photoUrl: 'https://images.unsplash.com/photo-1571771894821-ce9b6c11b08e?w=200&q=80',
  },
  {
    id: 'fruit-orange',
    name: 'Orange',
    keywords: ['orange', 'oranges', 'santara', 'kinnow'],
    category: 'Fruits',
    defaultUnit: '1 kg',
    defaultPrice: 65,
    photoUrl: 'https://images.unsplash.com/photo-1547514701-42782101795e?w=200&q=80',
  },
  {
    id: 'fruit-mango',
    name: 'Mango',
    keywords: ['mango', 'mangoes', 'aam'],
    category: 'Fruits',
    defaultUnit: '1 kg',
    defaultPrice: 180,
    photoUrl: 'https://images.unsplash.com/photo-1553279768-865429fa0078?w=200&q=80',
  },
  {
    id: 'fruit-grapes',
    name: 'Grapes',
    keywords: ['grape', 'grapes', 'angoor'],
    category: 'Fruits',
    defaultUnit: '500 g',
    defaultPrice: 60,
    photoUrl: 'https://images.unsplash.com/photo-1537640538966-79f369143f8f?w=200&q=80',
  },
  {
    id: 'fruit-pomegranate',
    name: 'Pomegranate',
    keywords: ['pomegranate', 'pomegranates', 'anar'],
    category: 'Fruits',
    defaultUnit: '1 kg',
    defaultPrice: 160,
    photoUrl: 'https://images.unsplash.com/photo-1615485290382-441e4d049cb5?w=200&q=80',
  },

  // Dairy
  {
    id: 'dairy-milk',
    name: 'Milk',
    keywords: ['milk', 'doodh', 'full cream'],
    category: 'Dairy',
    defaultUnit: '500 ml',
    defaultPrice: 34,
    photoUrl: 'https://images.unsplash.com/photo-1550583724-b2692b85b150?w=200&q=80',
  },
  {
    id: 'dairy-toned-milk',
    name: 'Toned Milk',
    keywords: ['toned', 'milk', 'doodh'],
    category: 'Dairy',
    defaultUnit: '1 L',
    defaultPrice: 58,
    photoUrl: 'https://images.unsplash.com/photo-1563636619-e9143da7973b?w=200&q=80',
  },
  {
    id: 'dairy-paneer',
    name: 'Paneer',
    keywords: ['paneer', 'cottage cheese'],
    category: 'Dairy',
    defaultUnit: '200 g',
    defaultPrice: 85,
    photoUrl: 'https://images.unsplash.com/photo-1631452180519-c014fe946bc7?w=200&q=80',
  },
  {
    id: 'dairy-curd',
    name: 'Curd',
    keywords: ['curd', 'dahi', 'yogurt'],
    category: 'Dairy',
    defaultUnit: '400 g',
    defaultPrice: 42,
    photoUrl: 'https://images.unsplash.com/photo-1488477181946-6428a0291777?w=200&q=80',
  },
  {
    id: 'dairy-butter',
    name: 'Butter',
    keywords: ['butter', 'makhan'],
    category: 'Dairy',
    defaultUnit: '100 g',
    defaultPrice: 56,
    photoUrl: 'https://images.unsplash.com/photo-1589985270826-4b7bb135bc9d?w=200&q=80',
  },

  // Meat
  {
    id: 'meat-chicken',
    name: 'Chicken',
    keywords: ['chicken', 'murga', 'poultry'],
    category: 'Meat',
    defaultUnit: '500 g',
    defaultPrice: 130,
    photoUrl: 'https://images.unsplash.com/photo-1604503468506-a8da13d82791?w=200&q=80',
  },
  {
    id: 'meat-mutton',
    name: 'Mutton',
    keywords: ['mutton', 'goat', 'bakra'],
    category: 'Meat',
    defaultUnit: '500 g',
    defaultPrice: 390,
    photoUrl: 'https://images.unsplash.com/photo-1544025162-d76694265947?w=200&q=80',
  },
  {
    id: 'meat-eggs',
    name: 'Eggs',
    keywords: ['egg', 'eggs', 'anda', 'ande'],
    category: 'Meat',
    defaultUnit: '6 pcs',
    defaultPrice: 48,
    photoUrl: 'https://images.unsplash.com/photo-1582722872445-44dc5f7e3c8f?w=200&q=80',
  },
  {
    id: 'meat-fish',
    name: 'Fish',
    keywords: ['fish', 'rohu', 'machli'],
    category: 'Meat',
    defaultUnit: '500 g',
    defaultPrice: 160,
    photoUrl: 'https://images.unsplash.com/photo-1534043464124-3be32fe00099?w=200&q=80',
  },
];

const PRIMARY_UNITS = ['1 kg', '500 g', '1 pc'];
const SECONDARY_UNITS = ['1 dozen', '1 L', '250 g', '100 g', '500 ml'];

const normalizeToken = (word: string): string => {
  const lower = word.toLowerCase().trim();
  if (lower.endsWith('ies') && lower.length > 4) return lower.slice(0, -3) + 'y';
  if (lower.endsWith('es') && lower.length > 4) return lower.slice(0, -2);
  if (lower.endsWith('s') && lower.length > 3) return lower.slice(0, -1);
  return lower;
};

interface AddProductModalProps {
  visible: boolean;
  onClose: () => void;
  onAddItem: (item: VendorStockItem) => void;
}

export const AddProductModal: React.FC<AddProductModalProps> = ({
  visible,
  onClose,
  onAddItem,
}) => {
  const insets = useSafeAreaInsets();
  const [name, setName] = useState('');
  const [priceText, setPriceText] = useState('');
  const [stockText, setStockText] = useState('10');
  const [subStockText, setSubStockText] = useState('0');
  const [unit, setUnit] = useState('1 kg');
  const [category, setCategory] = useState<ProductCategory>('Vegetables');
  const [selectedPreSeeded, setSelectedPreSeeded] = useState<PreSeededProduct | null>(null);
  const [uploadedPhotoUri, setUploadedPhotoUri] = useState<string | null>(null);
  const [imageSourceMode, setImageSourceMode] = useState<'preseeded' | 'uploaded'>('preseeded');
  const [showDropdown, setShowDropdown] = useState(false);

  // Reset form when modal closes
  useEffect(() => {
    if (!visible) {
      setName('');
      setPriceText('');
      setStockText('10');
      setSubStockText('0');
      setUnit('1 kg');
      setCategory('Vegetables');
      setSelectedPreSeeded(null);
      setUploadedPhotoUri(null);
      setImageSourceMode('preseeded');
      setShowDropdown(false);
    }
  }, [visible]);

  // Token-based autofill matching:
  // e.g. "kashmiri apples" -> "kashmiri" has no match, "apples" matches "Apple"
  const matchedProducts = useMemo(() => {
    const trimmed = name.trim().toLowerCase();
    if (!trimmed) return [];

    const tokens = trimmed.split(/\s+/).filter(Boolean);
    const scored: { product: PreSeededProduct; score: number }[] = [];

    for (const product of PRE_SEEDED_PRODUCTS) {
      const pName = product.name.toLowerCase();
      let score = 0;

      if (pName === trimmed) {
        score = 100;
      } else if (pName.startsWith(trimmed)) {
        score = 80;
      } else {
        for (const token of tokens) {
          const norm = normalizeToken(token);
          if (norm.length < 2) continue;

          if (pName === norm || product.keywords.includes(token) || product.keywords.includes(norm)) {
            score = Math.max(score, 70);
          } else if (
            pName.startsWith(norm) ||
            product.keywords.some((kw) => kw.startsWith(norm) || norm.startsWith(kw))
          ) {
            score = Math.max(score, 50);
          } else if (pName.includes(norm) || product.keywords.some((kw) => kw.includes(norm))) {
            score = Math.max(score, 30);
          }
        }
      }

      if (score > 0) {
        scored.push({ product, score });
      }
    }

    scored.sort((a, b) => b.score - a.score);
    return scored.map((s) => s.product);
  }, [name]);

  // Automatically identify the best pre-seeded match as user types (e.g. "kashmiri apples" -> Apple)
  const autoMatchedProduct = matchedProducts.length > 0 ? matchedProducts[0] : null;
  const activePreSeeded = selectedPreSeeded || autoMatchedProduct;

  const handleNameChange = (text: string) => {
    setName(text);
    if (selectedPreSeeded) {
      setSelectedPreSeeded(null);
    }

    // If empty or user just pressed space after finishing a word, hide dropdown
    if (!text.trim() || text.endsWith(' ')) {
      setShowDropdown(false);
      return;
    }

    // Check the active word being typed: if it's an exact match with no longer alternatives, hide dropdown
    const tokens = text.trim().toLowerCase().split(/\s+/);
    const lastToken = tokens[tokens.length - 1];
    const hasExactOnly =
      lastToken.length >= 2 &&
      PRE_SEEDED_PRODUCTS.some(
        (p) => p.name.toLowerCase() === lastToken || p.keywords.includes(lastToken)
      ) &&
      !PRE_SEEDED_PRODUCTS.some(
        (p) =>
          (p.name.toLowerCase().startsWith(lastToken) && p.name.toLowerCase() !== lastToken) ||
          p.keywords.some((kw) => kw.startsWith(lastToken) && kw !== lastToken)
      );

    setShowDropdown(!hasExactOnly);
  };

  const handleSelectAutofill = (product: PreSeededProduct) => {
    try {
      Vibration.vibrate(15);
    } catch {}
    setSelectedPreSeeded(product);
    setCategory(product.category);
    setUnit(product.defaultUnit);
    if (!priceText.trim()) {
      setPriceText(String(product.defaultPrice));
    }
    // Complete the active (last) word: "eg" -> "Eggs", "Farm eg" -> "Farm Eggs"
    const words = name.trim().split(/\s+/);
    if (words.length <= 1) {
      setName(product.name);
    } else {
      words[words.length - 1] = product.name;
      setName(words.join(' '));
    }
    if (!uploadedPhotoUri) {
      setImageSourceMode('preseeded');
    }
    setShowDropdown(false);
  };

  const pickImage = async (fromCamera: boolean) => {
    try {
      const options: ImagePicker.ImagePickerOptions = {
        mediaTypes: ['images'],
        allowsEditing: true,
        aspect: [1, 1],
        quality: 0.35,
        base64: true,
      };

      let result;
      if (fromCamera) {
        const { status } = await ImagePicker.requestCameraPermissionsAsync();
        if (status !== 'granted') {
          Alert.alert('Camera Permission', 'Please allow camera access to take product photos.');
          return;
        }
        result = await ImagePicker.launchCameraAsync(options);
      } else {
        const { status } = await ImagePicker.requestMediaLibraryPermissionsAsync();
        if (status !== 'granted') {
          Alert.alert('Gallery Permission', 'Please allow gallery access to pick product photos.');
          return;
        }
        result = await ImagePicker.launchImageLibraryAsync(options);
      }

      if (!result.canceled && result.assets && result.assets.length > 0) {
        const asset = result.assets[0];
        const uri = asset.base64
          ? `data:${asset.mimeType || 'image/jpeg'};base64,${asset.base64}`
          : asset.uri;
        setUploadedPhotoUri(uri);
        setImageSourceMode('uploaded');
      }
    } catch {
      Alert.alert('Photo Error', 'Could not open image picker.');
    }
  };

  const handleSave = () => {
    const cleanName = name.trim();
    if (!cleanName) {
      Alert.alert('Product Name Required', 'Please enter a product name.');
      return;
    }

    const parsedPrice = Number(priceText);
    if (!priceText.trim() || Number.isNaN(parsedPrice) || parsedPrice <= 0) {
      Alert.alert('Valid Price Required', 'Please enter a valid price in ₹.');
      return;
    }

    const resolvedPhotoUrl =
      imageSourceMode === 'uploaded' && uploadedPhotoUri
        ? uploadedPhotoUri
        : activePreSeeded?.photoUrl || uploadedPhotoUri || undefined;

    const resolvedCategory = selectedPreSeeded?.category || autoMatchedProduct?.category || category;
    const pricePaise = Math.round(parsedPrice * 100);
    const isCountUnit = unit === '1 dozen' || unit === '1 pc';
    const parsedPrimaryStock = Math.max(0, Number(stockText) || 0);
    const parsedSubStock = isCountUnit ? 0 : Math.max(0, Number(subStockText) || 0);

    const newItem: VendorStockItem = {
      id: `item-${Date.now()}`,
      nameEn: cleanName,
      nameHi: cleanName,
      category: resolvedCategory,
      unit,
      pricePaise,
      mrpPaise: Math.round(pricePaise * 1.15),
      isInStock: parsedPrimaryStock > 0 || parsedSubStock > 0,
      photoUrl: resolvedPhotoUrl,
      stockKg: parsedPrimaryStock,
      stockGrams: parsedSubStock,
    };

    try {
      Vibration.vibrate(25);
    } catch {}
    onAddItem(newItem);
    onClose();
  };

  return (
    <Modal
      visible={visible}
      transparent
      animationType="fade"
      statusBarTranslucent
      onRequestClose={onClose}
    >
      <KeyboardAvoidingView
        style={[
          styles.backdrop,
          {
            paddingTop: Math.max(insets.top, 12),
            paddingBottom: Math.max(insets.bottom, 16) + 8,
          },
        ]}
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
        keyboardVerticalOffset={Platform.OS === 'ios' ? 20 : 0}
      >
        <TouchableOpacity
          style={StyleSheet.absoluteFill}
          activeOpacity={1}
          onPress={onClose}
        />

        <View style={styles.dialogCard}>
          {/* Header */}
          <View style={styles.headerRow}>
            <View>
              <Text style={styles.title}>Add Product</Text>
              <Text style={styles.subtitle}>Enter item name, price & photo</Text>
            </View>
            <TouchableOpacity style={styles.closeBtn} onPress={onClose}>
              <Ionicons name="close" size={20} color="#475569" />
            </TouchableOpacity>
          </View>

          <ScrollView
            showsVerticalScrollIndicator={true}
            persistentScrollbar={true}
            keyboardShouldPersistTaps="handled"
            contentContainerStyle={styles.formContent}
          >
            {/* 1. Product Name + Overlayed Scrollable Autofill (max 5 visible rows) */}
            <View style={styles.nameSectionWrapper}>
              <Text style={styles.fieldLabel}>1. Product Name</Text>
              <View style={styles.inputBox}>
                <Ionicons name="search-outline" size={18} color="#64748B" style={{ marginRight: 8 }} />
                <TextInput
                  style={styles.textInput}
                  placeholder="e.g. Kashmiri Apples, Tomato, Milk"
                  placeholderTextColor="#94A3B8"
                  value={name}
                  onChangeText={handleNameChange}
                  onFocus={() => {
                    if (name.trim().length > 0) setShowDropdown(true);
                  }}
                />
                {name.length > 0 && (
                  <TouchableOpacity
                    onPress={() => {
                      setName('');
                      setSelectedPreSeeded(null);
                      setShowDropdown(false);
                    }}
                  >
                    <Ionicons name="close-circle" size={18} color="#94A3B8" />
                  </TouchableOpacity>
                )}
              </View>

              {/* Overlayed Scrollable Autofill Dropdown (image + name only, up to 5 items) */}
              {showDropdown && matchedProducts.length > 0 && (
                <View style={styles.autofillOverlay}>
                  <ScrollView
                    nestedScrollEnabled
                    keyboardShouldPersistTaps="handled"
                    style={styles.autofillScroll}
                  >
                    {matchedProducts.map((item, idx) => (
                      <TouchableOpacity
                        key={item.id}
                        style={[
                          styles.autofillRow,
                          idx < matchedProducts.length - 1 && styles.autofillRowBorder,
                        ]}
                        onPress={() => handleSelectAutofill(item)}
                        activeOpacity={0.75}
                      >
                        <Image source={{ uri: item.photoUrl }} style={styles.autofillThumb} />
                        <Text style={styles.autofillName} numberOfLines={1}>
                          {item.name}
                        </Text>
                      </TouchableOpacity>
                    ))}
                  </ScrollView>
                </View>
              )}
            </View>

            {/* 2. Price & Unit (Compact price input + most-used units beside it) */}
            <Text style={styles.fieldLabel}>2. Price & Unit</Text>
            <View style={styles.priceAndUnitsRow}>
              <View style={styles.priceInputBox}>
                <Text style={styles.rupeePrefix}>₹</Text>
                <TextInput
                  style={styles.priceInput}
                  placeholder="0"
                  placeholderTextColor="#94A3B8"
                  keyboardType="numeric"
                  value={priceText}
                  onChangeText={(t) => setPriceText(t.replace(/[^0-9.]/g, ''))}
                />
                <Text style={styles.unitSuffix}>/{unit}</Text>
              </View>

              <View style={styles.inlineUnitsRow}>
                {PRIMARY_UNITS.map((u) => {
                  const active = unit === u;
                  return (
                    <TouchableOpacity
                      key={u}
                      style={[styles.unitChip, active && styles.unitChipActive]}
                      onPress={() => setUnit(u)}
                    >
                      <Text style={[styles.unitChipText, active && styles.unitChipTextActive]}>
                        {u}
                      </Text>
                    </TouchableOpacity>
                  );
                })}
              </View>
            </View>

            <View style={styles.secondaryUnitsRow}>
              {SECONDARY_UNITS.map((u) => {
                const active = unit === u;
                return (
                  <TouchableOpacity
                    key={u}
                    style={[styles.unitChip, active && styles.unitChipActive]}
                    onPress={() => setUnit(u)}
                  >
                    <Text style={[styles.unitChipText, active && styles.unitChipTextActive]}>
                      {u}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </View>

            {/* 3. Current Stock (Dynamic based on selected unit: qty / kg+g / L+ml) */}
            <Text style={styles.fieldLabel}>3. Current Stock</Text>
            {unit === '1 dozen' || unit === '1 pc' ? (
              <View style={styles.stockRow}>
                <View style={styles.stockInputBox}>
                  <TextInput
                    style={styles.priceInput}
                    placeholder="10"
                    placeholderTextColor="#94A3B8"
                    keyboardType="numeric"
                    value={stockText}
                    onChangeText={(t) => setStockText(t.replace(/[^0-9.]/g, ''))}
                  />
                  <Text style={styles.unitSuffix}>qty</Text>
                </View>
                <View style={styles.stockQuickChips}>
                  {['5', '10', '20', '50'].map((val) => {
                    const active = stockText === val;
                    return (
                      <TouchableOpacity
                        key={val}
                        style={[styles.unitChip, active && styles.unitChipActive]}
                        onPress={() => setStockText(val)}
                      >
                        <Text style={[styles.unitChipText, active && styles.unitChipTextActive]}>
                          {val}
                        </Text>
                      </TouchableOpacity>
                    );
                  })}
                </View>
              </View>
            ) : (
              <View style={styles.stepperGroupRow}>
                {/* Primary Stepper: KILOS (KG) or LITRES (L) */}
                <View style={styles.stepperCol}>
                  <Text style={styles.stepperColLabel}>
                    {unit === '1 L' || unit === '500 ml' ? 'LITRES (L)' : 'KILOS (KG)'}
                  </Text>
                  <View style={styles.stepperPill}>
                    <TouchableOpacity
                      style={styles.stepperBtn}
                      onPress={() => {
                        const cur = Math.max(0, (Number(stockText) || 0) - 1);
                        setStockText(String(cur));
                      }}
                      activeOpacity={0.7}
                    >
                      <Ionicons name="remove" size={16} color="#334155" />
                    </TouchableOpacity>
                    <View style={styles.stepperCenter}>
                      <Text style={styles.stepperVal}>{Number(stockText) || 0}</Text>
                      <Text style={styles.stepperUnit}>
                        {unit === '1 L' || unit === '500 ml' ? 'L' : 'KG'}
                      </Text>
                    </View>
                    <TouchableOpacity
                      style={styles.stepperBtn}
                      onPress={() => {
                        const cur = (Number(stockText) || 0) + 1;
                        setStockText(String(cur));
                      }}
                      activeOpacity={0.7}
                    >
                      <Ionicons name="add" size={16} color="#334155" />
                    </TouchableOpacity>
                  </View>
                </View>

                {/* Secondary Stepper: GRAMS (G) or MILLILITRES (ML) */}
                <View style={styles.stepperCol}>
                  <Text style={styles.stepperColLabel}>
                    {unit === '1 L' || unit === '500 ml' ? 'MILLILITRES (ML)' : 'GRAMS (G)'}
                  </Text>
                  <View style={styles.stepperPill}>
                    <TouchableOpacity
                      style={styles.stepperBtn}
                      onPress={() => {
                        const cur = Math.max(0, (Number(subStockText) || 0) - 100);
                        setSubStockText(String(cur));
                      }}
                      activeOpacity={0.7}
                    >
                      <Ionicons name="remove" size={16} color="#334155" />
                    </TouchableOpacity>
                    <View style={styles.stepperCenter}>
                      <Text style={styles.stepperVal}>{Number(subStockText) || 0}</Text>
                      <Text style={styles.stepperUnit}>
                        {unit === '1 L' || unit === '500 ml' ? 'ML' : 'G'}
                      </Text>
                    </View>
                    <TouchableOpacity
                      style={styles.stepperBtn}
                      onPress={() => {
                        const next = (Number(subStockText) || 0) + 100;
                        if (next >= 1000) {
                          setStockText(String((Number(stockText) || 0) + 1));
                          setSubStockText(String(next - 1000));
                        } else {
                          setSubStockText(String(next));
                        }
                      }}
                      activeOpacity={0.7}
                    >
                      <Ionicons name="add" size={16} color="#334155" />
                    </TouchableOpacity>
                  </View>
                </View>
              </View>
            )}

            {/* 4. Product Image: Pre-seeded image beside Upload Photo */}
            <Text style={styles.fieldLabel}>4. Product Image</Text>
            <View style={styles.imagePickerRow}>
              {/* Pre-seeded matched image card */}
              {activePreSeeded ? (
                <TouchableOpacity
                  style={[
                    styles.imageOptionCard,
                    imageSourceMode === 'preseeded' && styles.imageOptionCardActive,
                  ]}
                  onPress={() => setImageSourceMode('preseeded')}
                  activeOpacity={0.8}
                >
                  <Image
                    source={{ uri: activePreSeeded.photoUrl }}
                    style={styles.previewImage}
                  />
                  <Text style={styles.imageOptionLabel} numberOfLines={1}>
                    {activePreSeeded.name} Photo
                  </Text>
                  {imageSourceMode === 'preseeded' && (
                    <View style={styles.selectedCheck}>
                      <Ionicons name="checkmark" size={12} color="#FFFFFF" />
                    </View>
                  )}
                </TouchableOpacity>
              ) : (
                <View style={styles.noMatchCard}>
                  <Ionicons name="image-outline" size={22} color="#94A3B8" />
                  <Text style={styles.noMatchText}>Type name for default photo</Text>
                </View>
              )}

              {/* Upload Photo card (shows uploaded preview if picked, else Camera/Gallery actions) */}
              <View
                style={[
                  styles.uploadCard,
                  imageSourceMode === 'uploaded' && uploadedPhotoUri && styles.imageOptionCardActive,
                ]}
              >
                {uploadedPhotoUri ? (
                  <TouchableOpacity
                    style={{ alignItems: 'center', width: '100%' }}
                    onPress={() => setImageSourceMode('uploaded')}
                    activeOpacity={0.8}
                  >
                    <Image source={{ uri: uploadedPhotoUri }} style={styles.previewImage} />
                    <Text style={styles.imageOptionLabel}>Your Photo</Text>
                  </TouchableOpacity>
                ) : (
                  <Text style={styles.uploadTitle}>Upload Photo</Text>
                )}

                <View style={styles.uploadBtnsRow}>
                  <TouchableOpacity
                    style={styles.uploadSmallBtn}
                    onPress={() => pickImage(true)}
                  >
                    <Ionicons name="camera-outline" size={15} color="#047A36" />
                    <Text style={styles.uploadSmallText}>Camera</Text>
                  </TouchableOpacity>
                  <TouchableOpacity
                    style={styles.uploadSmallBtn}
                    onPress={() => pickImage(false)}
                  >
                    <Ionicons name="images-outline" size={15} color="#047A36" />
                    <Text style={styles.uploadSmallText}>Gallery</Text>
                  </TouchableOpacity>
                </View>

                {imageSourceMode === 'uploaded' && uploadedPhotoUri && (
                  <View style={styles.selectedCheck}>
                    <Ionicons name="checkmark" size={12} color="#FFFFFF" />
                  </View>
                )}
              </View>
            </View>
          </ScrollView>

          {/* Footer Submit Button (greyed out until required fields are filled) */}
          {(() => {
            const isFormValid =
              name.trim().length > 0 &&
              priceText.trim().length > 0 &&
              !Number.isNaN(Number(priceText)) &&
              Number(priceText) > 0 &&
              (stockText.trim().length > 0 || subStockText.trim().length > 0);
            return (
              <TouchableOpacity
                style={[styles.saveBtn, !isFormValid && styles.saveBtnDisabled]}
                onPress={handleSave}
                disabled={!isFormValid}
                activeOpacity={0.85}
              >
                <Ionicons
                  name="checkmark-circle-outline"
                  size={18}
                  color={isFormValid ? '#FFFFFF' : '#94A3B8'}
                  style={{ marginRight: 6 }}
                />
                <Text style={[styles.saveBtnText, !isFormValid && styles.saveBtnTextDisabled]}>
                  Add to Store Stock
                </Text>
              </TouchableOpacity>
            );
          })()}
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
};

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(15, 23, 42, 0.5)',
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: 18,
  },
  dialogCard: {
    width: '100%',
    maxHeight: '94%',
    backgroundColor: '#FFFFFF',
    borderRadius: 22,
    padding: 18,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 10 },
    shadowOpacity: 0.18,
    shadowRadius: 20,
    elevation: 15,
  },
  headerRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 12,
  },
  title: {
    fontFamily: 'PlusJakartaSans-SemiBold',
    fontSize: 19,
    color: '#0F172A',
  },
  subtitle: {
    fontFamily: 'PlusJakartaSans-Regular',
    fontSize: 12.5,
    color: '#64748B',
    marginTop: 1,
  },
  closeBtn: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: '#F1F5F9',
    alignItems: 'center',
    justifyContent: 'center',
  },
  formContent: {
    paddingBottom: 10,
  },
  fieldLabel: {
    fontFamily: 'PlusJakartaSans-SemiBold',
    fontSize: 13,
    color: '#1E293B',
    marginBottom: 6,
    marginTop: 8,
  },
  inputBox: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#F8FAFC',
    borderWidth: 1.5,
    borderColor: '#CBD5E1',
    borderRadius: 12,
    paddingHorizontal: 12,
    height: 46,
  },
  textInput: {
    flex: 1,
    fontFamily: 'PlusJakartaSans-Medium',
    fontSize: 14.5,
    color: '#0F172A',
  },
  nameSectionWrapper: {
    position: 'relative',
    zIndex: 50,
  },
  // Overlayed scrollable autofill dropdown capped at 5 items height (~52px * 5 = 260px)
  autofillOverlay: {
    position: 'absolute',
    top: 78,
    left: 0,
    right: 0,
    backgroundColor: '#FFFFFF',
    borderWidth: 1.5,
    borderColor: '#BBF7D0',
    borderRadius: 14,
    overflow: 'hidden',
    maxHeight: 260,
    elevation: 12,
    zIndex: 999,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.14,
    shadowRadius: 12,
  },
  autofillScroll: {
    maxHeight: 260,
  },
  autofillRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 12,
    paddingVertical: 8,
    minHeight: 52,
  },
  autofillRowBorder: {
    borderBottomWidth: 1,
    borderBottomColor: '#F1F5F9',
  },
  autofillThumb: {
    width: 36,
    height: 36,
    borderRadius: 8,
    backgroundColor: '#F1F5F9',
    marginRight: 10,
  },
  autofillName: {
    fontFamily: 'PlusJakartaSans-SemiBold',
    fontSize: 14.5,
    color: '#0F172A',
    flex: 1,
  },
  priceAndUnitsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  priceInputBox: {
    width: 132,
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#F8FAFC',
    borderWidth: 1.5,
    borderColor: '#CBD5E1',
    borderRadius: 12,
    paddingHorizontal: 10,
    height: 44,
  },
  rupeePrefix: {
    fontFamily: 'PlusJakartaSans-SemiBold',
    fontSize: 15,
    lineHeight: 19,
    includeFontPadding: false,
    textAlignVertical: 'center',
    color: '#047A36',
    marginRight: 4,
  },
  priceInput: {
    flex: 1,
    fontFamily: 'PlusJakartaSans-SemiBold',
    fontSize: 15,
    includeFontPadding: false,
    textAlignVertical: 'center',
    color: '#0F172A',
    paddingVertical: 0,
  },
  unitSuffix: {
    fontFamily: 'PlusJakartaSans-Medium',
    fontSize: 12,
    lineHeight: 15,
    includeFontPadding: false,
    textAlignVertical: 'center',
    color: '#64748B',
    marginLeft: 2,
  },
  inlineUnitsRow: {
    flex: 1,
    flexDirection: 'row',
    gap: 6,
    alignItems: 'center',
    justifyContent: 'flex-start',
  },
  secondaryUnitsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
    marginTop: 8,
  },
  stockRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  stockInputBox: {
    width: 104,
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#F8FAFC',
    borderWidth: 1.5,
    borderColor: '#CBD5E1',
    borderRadius: 12,
    paddingHorizontal: 10,
    height: 44,
  },
  stockQuickChips: {
    flex: 1,
    flexDirection: 'row',
    gap: 6,
    alignItems: 'center',
  },
  stepperGroupRow: {
    flexDirection: 'row',
    gap: 10,
  },
  stepperCol: {
    flex: 1,
  },
  stepperColLabel: {
    fontFamily: 'PlusJakartaSans-SemiBold',
    fontSize: 10.5,
    color: '#64748B',
    letterSpacing: 0.4,
    marginBottom: 6,
  },
  stepperPill: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: '#F8FAFC',
    borderWidth: 1.5,
    borderColor: '#CBD5E1',
    borderRadius: 14,
    paddingHorizontal: 5,
    paddingVertical: 5,
  },
  stepperBtn: {
    width: 34,
    height: 36,
    borderRadius: 10,
    backgroundColor: '#FFFFFF',
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.06,
    shadowRadius: 2,
    elevation: 1,
  },
  stepperCenter: {
    alignItems: 'center',
    justifyContent: 'center',
    minWidth: 36,
  },
  stepperVal: {
    fontFamily: 'PlusJakartaSans-SemiBold',
    fontSize: 16,
    color: '#0F172A',
    lineHeight: 19,
    includeFontPadding: false,
    textAlignVertical: 'center',
  },
  stepperUnit: {
    fontFamily: 'PlusJakartaSans-Medium',
    fontSize: 10,
    lineHeight: 13,
    includeFontPadding: false,
    textAlignVertical: 'center',
    color: '#64748B',
    marginTop: 1,
  },
  unitChip: {
    paddingHorizontal: 11,
    paddingVertical: 7,
    borderRadius: 10,
    backgroundColor: '#F8FAFC',
    borderWidth: 1,
    borderColor: '#CBD5E1',
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },
  unitChipActive: {
    backgroundColor: '#047A36',
    borderColor: '#047A36',
  },
  unitChipText: {
    fontFamily: 'PlusJakartaSans-Medium',
    fontSize: 12,
    lineHeight: 15,
    includeFontPadding: false,
    textAlignVertical: 'center',
    color: '#334155',
  },
  unitChipTextActive: {
    color: '#FFFFFF',
  },
  imagePickerRow: {
    flexDirection: 'row',
    gap: 10,
    marginTop: 2,
  },
  imageOptionCard: {
    flex: 1,
    borderRadius: 14,
    borderWidth: 1.5,
    borderColor: '#E2E8F0',
    backgroundColor: '#F8FAFC',
    padding: 10,
    alignItems: 'center',
    justifyContent: 'center',
    position: 'relative',
  },
  imageOptionCardActive: {
    borderColor: '#047A36',
    backgroundColor: '#F0FDF4',
  },
  noMatchCard: {
    flex: 1,
    borderRadius: 14,
    borderWidth: 1.5,
    borderStyle: 'dashed',
    borderColor: '#CBD5E1',
    backgroundColor: '#F8FAFC',
    padding: 10,
    alignItems: 'center',
    justifyContent: 'center',
    minHeight: 110,
  },
  noMatchText: {
    fontFamily: 'PlusJakartaSans-Regular',
    fontSize: 11,
    color: '#94A3B8',
    textAlign: 'center',
    marginTop: 6,
  },
  uploadCard: {
    flex: 1.15,
    borderRadius: 14,
    borderWidth: 1.5,
    borderColor: '#E2E8F0',
    backgroundColor: '#F8FAFC',
    padding: 10,
    alignItems: 'center',
    justifyContent: 'center',
    position: 'relative',
    minHeight: 110,
  },
  previewImage: {
    width: 56,
    height: 56,
    borderRadius: 10,
    backgroundColor: '#E2E8F0',
    marginBottom: 6,
  },
  imageOptionLabel: {
    fontFamily: 'PlusJakartaSans-Medium',
    fontSize: 11.5,
    color: '#1E293B',
    textAlign: 'center',
  },
  uploadTitle: {
    fontFamily: 'PlusJakartaSans-SemiBold',
    fontSize: 12.5,
    color: '#334155',
    marginBottom: 8,
  },
  uploadBtnsRow: {
    flexDirection: 'row',
    gap: 6,
    marginTop: 4,
  },
  uploadSmallBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#BBF7D0',
    paddingHorizontal: 8,
    paddingVertical: 5,
    borderRadius: 8,
    gap: 4,
    flexShrink: 0,
  },
  uploadSmallText: {
    fontFamily: 'PlusJakartaSans-Medium',
    fontSize: 11,
    lineHeight: 14,
    includeFontPadding: false,
    textAlignVertical: 'center',
    color: '#047A36',
  },
  selectedCheck: {
    position: 'absolute',
    top: 6,
    right: 6,
    width: 18,
    height: 18,
    borderRadius: 9,
    backgroundColor: '#047A36',
    alignItems: 'center',
    justifyContent: 'center',
  },
  saveBtn: {
    marginTop: 14,
    backgroundColor: '#047A36',
    height: 48,
    borderRadius: 14,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
  },
  saveBtnDisabled: {
    backgroundColor: '#E2E8F0',
  },
  saveBtnText: {
    fontFamily: 'PlusJakartaSans-SemiBold',
    fontSize: 15,
    lineHeight: 19,
    includeFontPadding: false,
    textAlignVertical: 'center',
    color: '#FFFFFF',
  },
  saveBtnTextDisabled: {
    color: '#94A3B8',
  },
});
