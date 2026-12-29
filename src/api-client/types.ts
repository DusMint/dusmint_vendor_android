/**
 * API Contracts and Data Models for Dusmint Mobile & Backend
 * Generated based on tech.md and Supabase SQL schema
 */

export interface UserProfile {
  id: string;
  phone: string;
  fullName?: string;
  email?: string;
  preferredLanguage: 'en' | 'hi' | 'mr';
  trustTier: 1 | 2 | 3;
  isVegOnly: boolean;
  avatarUrl?: string;
  createdAt: string;
}

export interface Address {
  id: string;
  userId: string;
  clusterId?: string;
  label: 'home' | 'work' | 'other';
  houseNo: string;
  buildingName?: string;
  streetArea: string;
  landmark?: string;
  pincode: string;
  latitude: number;
  longitude: number;
  isDefault: boolean;
}

export interface ClusterInfo {
  clusterId: string;
  clusterName: string;
  city: string;
  distanceMeters: number;
  isServiceable: boolean;
}

export interface DeliverySlot {
  id: string;
  clusterId: string;
  name: string;
  slotType: 'morning' | 'evening';
  startTime: string; // HH:mm:ss
  endTime: string;
  orderCutoffTime: string;
  maxOrdersCapacity: number;
  isActive: boolean;
}

export interface VendorShop {
  id: string;
  clusterId: string;
  shopName: string;
  ownerName: string;
  category: 'vegetables' | 'fruits' | 'dairy' | 'meat' | 'staples' | 'medicine';
  addressText: string;
  fssaiLicenseNo?: string;
  drugLicenseNo?: string;
  pharmacistName?: string;
  isDrugLicenseVerified?: boolean;
  score: number;
  isOpen: boolean;
  bannerPhotoUrl?: string;
  totalDeliveredOrders: number;
}

export interface CatalogueCategory {
  id: string;
  nameEn: string;
  nameHi?: string;
  slug: string;
  iconUrl?: string;
  displayOrder: number;
}

export interface CatalogueItem {
  id: string;
  vendorId: string;
  categoryId: string;
  nameEn: string;
  nameHi?: string;
  unit: string;
  stepQuantity: number;
  pricePaise: number;
  mandiBandMinPaise?: number;
  mandiBandMaxPaise?: number;
  photoUrl?: string;
  isInStock: boolean;
}

export type OrderStatus =
  | 'placed'
  | 'confirmed'
  | 'packing'
  | 'ready_for_pickup'
  | 'assigned_to_rider'
  | 'out_for_delivery'
  | 'delivered'
  | 'cancelled';

export interface OrderCartItem {
  itemId: string;
  quantity: number;
  vendorId: string;
  pricePaise: number;
  unit: string;
  nameEn: string;
}

export interface CreateOrderPayload {
  clusterId: string;
  deliverySlotId: string;
  addressId: string;
  substitutionPreference: 'replace_with_similar' | 'remove_if_unavailable';
  customerNotes?: string;
  items: {
    itemId: string;
    vendorId: string;
    quantity: number;
  }[];
  paymentMode: 'upi_intent' | 'upi_on_delivery' | 'card_or_netbanking';
}

export interface OrderSummary {
  id: string;
  orderCode: string;
  status: OrderStatus;
  slotName: string;
  itemCount: number;
  totalPaise: number;
  deliveryFeePaise: number;
  paymentMode: string;
  paymentStatus: string;
  deliveryOtp?: string; // 4-digit code presented to rider
  claimWindowExpiresAt?: string;
  createdAt: string;
  vendorParts: {
    vendorName: string;
    shopCategory: string;
    status: string;
    packedWeightGrams?: number;
    proofPhotoUrl?: string;
    sealQrCode?: string;
  }[];
}

export interface QualityClaimPayload {
  orderId: string;
  orderItemId: string;
  claimType: 'underweight' | 'damaged_or_rotten' | 'missing_item' | 'incorrect_item';
  scannedSealQr?: string;
  claimedWeightGrams?: number;
  proofPhotoUrl: string;
  customerRemarks?: string;
}

// --- Vendor Operations Types ---
export interface VendorProfileInfo {
  id: string;
  auth_user_id?: string | null;
  name: string;
  owner_name?: string;
  owner_phone?: string;
  category: string;
  cluster_id?: string;
  is_open?: boolean;
  has_active_subscription?: boolean;
  score?: number;
  commission_pct?: number;
  bank_or_upi?: string;
  payout_mode?: string;
  pan_number?: string | null;
  aadhaar_number?: string | null;
  aadhaar_masked?: string | null;
  account_holder_name?: string | null;
  bank_account_last4?: string | null;
  bank_account_masked?: string | null;
  ifsc_code?: string | null;
  bank_name?: string | null;
  branch_name?: string | null;
  bank_verified?: boolean;
  bank_verification_status?: string | null;
  bank_verification_method?: string | null;
  razorpay_fund_account_id?: string | null;
  address?: string;
  street_address?: string;
  lat?: number;
  lng?: number;
  shop_photo_urls?: string[];
  status?: string;
  cluster_name?: string;
  cluster_city?: string;
  drug_license_no?: string | null;
  drug_license_photo_url?: string | null;
  pharmacist_name?: string | null;
  is_drug_license_verified?: boolean;
  rx_enabled?: boolean;
  created_at?: string;
}

export interface VendorOrderItem {
  id: string;
  name: string;
  unit: string;
  quantity: number;
  pricePaise: number;
  status?: 'included' | 'unavailable' | 'substituted' | string;
}

export interface VendorOrderPart {
  partId: string;
  orderId: string;
  orderCode: string;
  status: 'pending' | 'accepted' | 'packing' | 'ready' | 'picked_up' | 'delivered';
  slotName?: string;
  slotTime: string;
  paymentMode?: string;
  collectAmountPaise?: number;
  subtotalPaise: number;
  commissionPct?: number;
  netPayoutPaise?: number;
  pickupOtp?: string | null;
  packedWeightGrams?: number | null;
  sealQr?: string | null;
  acceptDeadline?: string | null;
  rejectReason?: string | null;
  packedAt?: string | null;
  readyAt?: string | null;
  pickedUpAt?: string | null;
  deliveredAt?: string | null;
  settlementStatus?: 'settled' | 'pending_batch' | null;
  createdAt?: string;
  driverName?: string | null;
  riderName?: string | null;
  riderPhone?: string | null;
  rideStatus?: string | null;
  customerPhone?: string | null;
  customerDistrict?: string | null;
  items: VendorOrderItem[];
}

export interface VendorStockItem {
  id: string;
  nameEn: string;
  nameHi?: string;
  category: string;
  unit: string;
  pricePaise: number;
  mrpPaise?: number;
  isInStock: boolean;
  photoUrl?: string;
  stockKg?: number;
  stockGrams?: number;
  reservedKg?: number;
}

export interface VendorEarningsOrderItem {
  name: string;
  qtyText: string;
  rateText: string;
  itemTotal: number;
}

export interface VendorEarningsOrderRecord {
  id: string;
  orderId?: string;
  orderCode: string;
  dateStr: string;
  timestamp: number;
  payoutAmount: number;
  status: 'Delivered' | 'Cancelled' | 'Ready' | 'In Progress';
  items: VendorEarningsOrderItem[];
}

export interface VendorSettlementRecord {
  id?: string;
  date: string;
  dateStr?: string;
  amountPaise: number;
  refId?: string;
  status: string;
  upiId?: string;
}

export interface VendorEarningsData {
  range?: 'today' | 'week' | 'month';
  todaySalesPaise: number;
  todayNetIncomePaise?: number;
  todayOrdersCount?: number;
  todayDeliveredCount?: number;
  rangeSalesPaise?: number;
  rangeNetIncomePaise?: number;
  rangeOrdersCount?: number;
  rangeDeliveredCount?: number;
  commissionDeductedPaise: number;
  netPayoutPendingPaise: number;
  remainingSettlementPaise?: number;
  payoutVpa: string;
  settlementSchedule: string;
  orderHistory?: VendorEarningsOrderRecord[];
  recentSettlements: VendorSettlementRecord[];
}

export interface VendorSubscriptionPlan {
  id: string;
  name: string;
  duration_hours: number;
  original_price: number;
  price: number;
  badge?: string | null;
  discount_label?: string | null;
  description?: string | null;
  is_active: boolean;
  sort_order: number;
}

export interface VendorSubscriptionRecord {
  id: string;
  vendor_id: string;
  plan_id?: string | null;
  plan_name: string;
  duration_hours: number;
  amount_paid: number;
  razorpay_order_id?: string | null;
  razorpay_payment_id?: string | null;
  status: 'pending' | 'active' | 'expired' | 'failed';
  started_at?: string | null;
  expires_at?: string | null;
  created_at: string;
}

export interface VendorActiveSubscriptionResponse {
  active: boolean;
  subscription: VendorSubscriptionRecord | null;
  remaining_ms?: number;
  remaining_hours?: number;
  remaining_minutes?: number;
  formatted_remaining?: string;
}
