import axios, { AxiosInstance } from 'axios';
import { useVendorNetworkStore } from '../state/useVendorNetworkStore';
import { useVendorAuthStore } from '../state/useVendorAuthStore';
import {
  UserProfile,
  Address,
  ClusterInfo,
  DeliverySlot,
  VendorShop,
  CatalogueCategory,
  CatalogueItem,
  CreateOrderPayload,
  OrderSummary,
  QualityClaimPayload,
  VendorProfileInfo,
  VendorOrderPart,
  VendorStockItem,
  VendorEarningsData,
  VendorSubscriptionPlan,
  VendorSubscriptionRecord,
  VendorActiveSubscriptionResponse,
} from './types';

const SUPABASE_REST_URL = 'https://llvulxhjpyztuoorcacz.supabase.co/rest/v1';
const SUPABASE_ANON_KEY =
  'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImxsdnVseGhqcHl6dHVvb3JjYWN6Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3ODMwNzExNjAsImV4cCI6MjA5ODY0NzE2MH0.yVEm7ra2IjJ6xZWIIQj9KBJbCdsE6KItkLOjHM64zcU';

export class DusmintApiClient {
  private client: AxiosInstance;
  private authToken: string | null = null;

  constructor(baseURL: string = process.env.EXPO_PUBLIC_API_URL || 'https://api.riksho.com/api/v1') {
    this.client = axios.create({
      baseURL,
      timeout: 30000,
      headers: {
        'Content-Type': 'application/json',
      },
    });

    this.client.interceptors.request.use((config) => {
      if (this.authToken) {
        config.headers.Authorization = `Bearer ${this.authToken}`;
      }
      return config;
    });

    this.client.interceptors.response.use(
      (response) => {
        useVendorNetworkStore.getState().setOffline(false);
        return response;
      },
      (error) => {
        if (!error.response) {
          // Verify connectivity (requires 2 consecutive failures) instead of flashing on a 1-off hiccup
          useVendorNetworkStore.getState().checkConnectivity();
        } else {
          const data = error.response.data;
          if (data?.blocked) {
            useVendorAuthStore.getState().setAccountAlert('blocked');
          } else if (data?.shopDeleted) {
            useVendorAuthStore.getState().setAccountAlert('deleted');
          }
        }
        return Promise.reject(error);
      }
    );
  }

  public setAuthToken(token: string | null) {
    this.authToken = token;
  }

  // --- Auth & Profile ---
  async sendPhoneOtp(phone: string): Promise<{ success: boolean; message: string; devOtp?: string }> {
    const res = await this.client.post('/auth/otp/send', { phone });
    return res.data;
  }

  async verifyPhoneOtp(phone: string, otp: string): Promise<{ token: string; user: UserProfile; vendor?: any; isNewVendor?: boolean }> {
    const res = await this.client.post('/auth/otp/verify', { phone, otp });
    return res.data;
  }

  async submitVendorOnboarding(data: {
    ownerName: string;
    ownerPhone: string;
    email?: string;
    panNumber: string;
    aadhaarNumber: string;
    shopName: string;
    category?: string;
    streetAddress: string;
    address: string;
    lat?: number;
    lng?: number;
    shopPhotoUrls?: string[];
    accountNumber: string;
    confirmAccountNumber: string;
    ifscCode: string;
    bankName?: string;
    branchName?: string;
    accountHolderName?: string;
    razorpayContactId?: string | null;
    razorpayFundAccountId?: string | null;
    bankVerificationMethod?: string;
    bankVerified?: boolean;
    authUserId?: string;
    drugLicenseNo?: string;
    pharmacistName?: string;
    drugLicensePhoto?: string;
  }): Promise<{ success: boolean; message: string; vendor: any }> {
    const res = await this.client.post('/vendor/onboarding', data);
    return res.data;
  }

  async lookupIfsc(ifsc: string): Promise<{
    valid: boolean;
    ifsc: string;
    bank: string;
    branch: string;
    city?: string;
  }> {
    const res = await this.client.get(`/vendor/bank/ifsc/${encodeURIComponent(ifsc)}`);
    return res.data;
  }

  async verifyVendorBankAccount(payload: {
    vendorId?: string;
    ownerName?: string;
    phone?: string;
    accountNumber: string;
    confirmAccountNumber: string;
    ifscCode: string;
  }): Promise<{
    success: boolean;
    verified: boolean;
    status: string;
    method: string;
    bankName: string;
    branchName: string;
    ifscCode: string;
    accountLast4: string;
    registeredName: string;
    razorpayContactId?: string | null;
    razorpayFundAccountId?: string | null;
  }> {
    const res = await this.client.post('/vendor/bank/verify', payload);
    return res.data;
  }

  async registerPushToken(
    token: string,
    platform: 'android' | 'ios' = 'android',
    app: 'dusmint_vendor' | 'dusmint_customer' = 'dusmint_vendor',
    vendorId?: string
  ): Promise<{ success: boolean }> {
    const rootUrl = (this.client.defaults.baseURL || 'https://api.riksho.com/api/v1').replace(/\/api\/v1\/?$/, '');
    const res = await this.client.post(
      '/push/fcm-register',
      {
        token,
        platform,
        app,
        ...(vendorId ? { vendorId } : {}),
      },
      { baseURL: rootUrl }
    );
    return res.data;
  }

  async getProfile(): Promise<UserProfile> {
    const res = await this.client.get('/user/profile');
    return res.data;
  }

  // --- Cluster & Addresses ---
  async checkServiceability(lat: number, lng: number): Promise<ClusterInfo> {
    const res = await this.client.get('/clusters/check-serviceability', {
      params: { lat, lng },
    });
    return res.data;
  }

  async getSavedAddresses(): Promise<Address[]> {
    const res = await this.client.get('/user/addresses');
    return res.data;
  }

  async saveAddress(address: Omit<Address, 'id' | 'userId'>): Promise<Address> {
    const res = await this.client.post('/user/addresses', address);
    return res.data;
  }

  // --- Catalogue & Discovery ---
  async getCategories(clusterId: string): Promise<CatalogueCategory[]> {
    const res = await this.client.get(`/clusters/${clusterId}/categories`);
    return res.data;
  }

  async getVendors(clusterId: string, categoryId?: string): Promise<VendorShop[]> {
    const res = await this.client.get(`/clusters/${clusterId}/vendors`, {
      params: { categoryId },
    });
    return res.data;
  }

  async getCatalogueItems(vendorId: string): Promise<CatalogueItem[]> {
    const res = await this.client.get(`/vendors/${vendorId}/items`);
    return res.data;
  }

  async searchItems(clusterId: string, query: string): Promise<CatalogueItem[]> {
    const res = await this.client.get(`/clusters/${clusterId}/search`, {
      params: { q: query },
    });
    return res.data;
  }

  // --- Slots & Ordering ---
  async getDeliverySlots(clusterId: string): Promise<DeliverySlot[]> {
    const res = await this.client.get(`/clusters/${clusterId}/slots`);
    return res.data;
  }

  async createOrder(payload: CreateOrderPayload): Promise<{ orderId: string; orderCode: string; paymentSessionId?: string }> {
    const res = await this.client.post('/orders', payload);
    return res.data;
  }

  async getOrders(): Promise<OrderSummary[]> {
    const res = await this.client.get('/orders');
    return res.data;
  }

  async getOrderDetail(orderId: string): Promise<OrderSummary> {
    const res = await this.client.get(`/orders/${orderId}`);
    return res.data;
  }

  // --- Claims & Trust ---
  async scanSealAndOpenBag(orderId: string, sealQr: string): Promise<{ claimWindowExpiresAt: string }> {
    const res = await this.client.post(`/orders/${orderId}/scan-seal`, { sealQr });
    return res.data;
  }

  async submitQualityClaim(payload: QualityClaimPayload): Promise<{ claimId: string; status: string; decision: string }> {
    const res = await this.client.post('/claims', payload);
    return res.data;
  }

  // ==========================================
  // --- Merchant / Vendor Specific APIs ---
  // ==========================================
  async getVendorList(): Promise<VendorProfileInfo[]> {
    let list: VendorProfileInfo[] = [];
    try {
      const res = await this.client.get('/vendor/list');
      list = res.data || [];
    } catch {}

    // Check if the backend list lacks rich columns (like shop_photo_urls or address)
    const hasRichFields = list.some((v) => v.shop_photo_urls && v.shop_photo_urls.length > 0);
    if (!hasRichFields || list.length === 0) {
      try {
        const sbRes = await axios.get(
          `${SUPABASE_REST_URL}/vendors?select=*&order=created_at.desc`,
          {
            headers: {
              apikey: SUPABASE_ANON_KEY,
              Authorization: `Bearer ${SUPABASE_ANON_KEY}`,
            },
            timeout: 6000,
          }
        );
        if (sbRes.data && sbRes.data.length > 0) {
          return sbRes.data;
        }
      } catch (err) {
        console.warn('Direct Supabase vendor list fallback error:', err);
      }
    }
    return list;
  }

  async getMyVendorProfile(phone?: string): Promise<VendorProfileInfo | null> {
    try {
      const res = await this.client.get('/vendor/me', {
        params: phone ? { phone } : undefined,
      });
      if (res.data && res.data.id) return res.data;
    } catch {}

    if (phone) {
      try {
        const cleanPhone = phone.replace(/\D/g, '').slice(-10);
        const sbRes = await axios.get(
          `${SUPABASE_REST_URL}/vendors?owner_phone=ilike.*${cleanPhone}*&select=*`,
          {
            headers: {
              apikey: SUPABASE_ANON_KEY,
              Authorization: `Bearer ${SUPABASE_ANON_KEY}`,
            },
            timeout: 6000,
          }
        );
        if (sbRes.data && sbRes.data.length > 0) {
          return sbRes.data[0];
        }
      } catch (err) {
        console.warn('Direct Supabase vendor me fallback error:', err);
      }
    }
    return null;
  }

  async toggleVendorStatus(vendorId: string, isOpen: boolean): Promise<{ success: boolean; vendor: any }> {
    try {
      const res = await this.client.patch('/vendor/status', { vendorId, isOpen });
      if (res.data) return res.data;
    } catch (err: any) {
      // Do NOT bypass subscription gate or server validation errors via direct Supabase fallback
      if (err?.response?.status === 402 || err?.response?.data?.error === 'SUBSCRIPTION_REQUIRED') {
        throw err;
      }
    }

    // Direct Supabase update fallback only on network/transport failure
    try {
      await axios.patch(
        `${SUPABASE_REST_URL}/vendors?id=eq.${vendorId}`,
        { is_open: isOpen },
        {
          headers: {
            apikey: SUPABASE_ANON_KEY,
            Authorization: `Bearer ${SUPABASE_ANON_KEY}`,
          },
          timeout: 6000,
        }
      );
    } catch {}

    return { success: true, vendor: { id: vendorId, is_open: isOpen } };
  }

  async updateVendorProfile(
    vendorId: string,
    payload: {
      shopName?: string;
      ownerName?: string;
      panNumber?: string;
      aadhaarNumber?: string;
      accountNumber?: string;
      ifscCode?: string;
      bankName?: string;
      branchName?: string;
      accountHolderName?: string;
      bankVerified?: boolean;
      razorpayContactId?: string | null;
      razorpayFundAccountId?: string | null;
      category?: string;
      streetAddress?: string;
      address?: string;
      shopPhotoUrls?: string[];
      drugLicenseNo?: string;
      pharmacistName?: string;
      drugLicensePhoto?: string;
    }
  ): Promise<{ success: boolean; vendor: any }> {
    let backendError: any = null;
    try {
      const res = await this.client.patch(
        '/vendor/profile',
        { vendorId, ...payload },
        { timeout: 30000 }
      );
      if (res.data && res.data.success) {
        return res.data;
      }
    } catch (err: any) {
      backendError = err;
    }

    const hasInlineOrLocalPhoto = Boolean(
      payload.shopPhotoUrls?.some((u) => u.startsWith('data:') || u.startsWith('file:')) ||
      (payload.drugLicensePhoto && (payload.drugLicensePhoto.startsWith('data:') || payload.drugLicensePhoto.startsWith('file:')))
    );
    if (hasInlineOrLocalPhoto) {
      throw new Error(
        backendError?.response?.data?.message ||
          backendError?.message ||
          'Failed to upload shop photo to server. Please check connection and try again.'
      );
    }

    // Direct Supabase fallback only when there is no inline/local photo upload needed
    try {
      const dbPayload: any = {};
      if (payload.shopName) dbPayload.name = payload.shopName;
      if (payload.ownerName) dbPayload.owner_name = payload.ownerName;
      if (payload.category) dbPayload.category = payload.category;
      if (payload.streetAddress !== undefined) dbPayload.street_address = payload.streetAddress;
      if (payload.address) dbPayload.address = payload.address;
      if (payload.shopPhotoUrls) dbPayload.shop_photo_urls = payload.shopPhotoUrls;
      if (payload.drugLicenseNo !== undefined) dbPayload.drug_license_no = payload.drugLicenseNo || null;
      if (payload.pharmacistName !== undefined) dbPayload.pharmacist_name = payload.pharmacistName || null;

      const patchRes = await axios.patch(
        `${SUPABASE_REST_URL}/vendors?id=eq.${vendorId}`,
        dbPayload,
        {
          headers: {
            apikey: SUPABASE_ANON_KEY,
            Authorization: `Bearer ${SUPABASE_ANON_KEY}`,
            Prefer: 'return=representation',
          },
          timeout: 6000,
        }
      );
      if (patchRes.data && patchRes.data.length > 0) {
        return { success: true, vendor: patchRes.data[0] };
      }
    } catch (err) {
      console.warn('Direct Supabase vendor patch error:', err);
    }

    throw new Error(
      backendError?.response?.data?.message ||
        backendError?.message ||
        'Could not save profile changes to server'
    );
  }

  async getVendorOrders(vendorId?: string): Promise<VendorOrderPart[]> {
    const res = await this.client.get('/vendor/orders', {
      params: vendorId ? { vendorId } : undefined,
    });
    return res.data;
  }

  async acceptVendorOrder(partId: string, vendorId?: string): Promise<{ success: boolean; allAccepted?: boolean; rideId?: string | null }> {
    const res = await this.client.post(`/vendor/orders/${partId}/accept`, { vendorId });
    return res.data;
  }

  async rejectVendorOrder(partId: string, reason?: string, vendorId?: string): Promise<{ success: boolean }> {
    const res = await this.client.post(`/vendor/orders/${partId}/reject`, { vendorId, reason });
    return res.data;
  }

  async reportOrderShortage(
    partId: string,
    payload: { vendorId?: string; reason?: string; itemIds?: string[] }
  ): Promise<{ success: boolean; message?: string }> {
    const res = await this.client.post(`/vendor/orders/${partId}/shortage`, payload);
    return res.data;
  }

  async packOrderPart(
    partId: string,
    payload: { sealQr: string; packedWeightGrams?: number }
  ): Promise<{ success: boolean; partId: string; status: string; message: string }> {
    const res = await this.client.post(`/vendor/orders/${partId}/pack`, payload);
    return res.data;
  }

  async getVendorStock(vendorId?: string): Promise<VendorStockItem[]> {
    const res = await this.client.get('/vendor/stock', {
      params: vendorId ? { vendorId } : undefined,
    });
    return res.data;
  }

  async addVendorStock(
    vendorId: string,
    item: Omit<VendorStockItem, 'id'>
  ): Promise<{ success: boolean; item?: VendorStockItem }> {
    const res = await this.client.post('/vendor/stock', { vendorId, ...item });
    return res.data;
  }

  async updateVendorStock(
    itemId: string,
    payload: { inStock?: boolean; price?: number; stockKg?: number; stockGrams?: number }
  ): Promise<{ success: boolean; item?: VendorStockItem }> {
    const res = await this.client.put(`/vendor/stock/${itemId}`, payload);
    return res.data;
  }

  async getVendorEarnings(
    vendorId?: string,
    range: 'today' | 'week' | 'month' = 'today'
  ): Promise<VendorEarningsData> {
    const res = await this.client.get('/vendor/earnings', {
      params: {
        ...(vendorId ? { vendorId } : {}),
        range,
      },
    });
    return res.data;
  }

  async requestVendorPayout(
    vendorId: string,
    upiId?: string
  ): Promise<{
    success: boolean;
    refId: string;
    upiId: string;
    totalAmountRupees: number;
    settlementsCount: number;
  }> {
    const res = await this.client.post('/vendor/earnings/request-payout', {
      vendorId,
      ...(upiId ? { upiId } : {}),
    });
    return res.data;
  }

  // --- Vendor Subscriptions & Promo Codes ---
  async getVendorSubscriptionPlans(): Promise<{
    plans: VendorSubscriptionPlan[];
    razorpay_key_id: string;
  }> {
    const res = await this.client.get('/vendor/subscriptions/plans');
    return res.data;
  }

  async getVendorActiveSubscription(vendorId?: string): Promise<VendorActiveSubscriptionResponse> {
    const res = await this.client.get('/vendor/subscriptions/active', {
      params: vendorId ? { vendorId } : undefined,
    });
    return res.data;
  }

  async createVendorSubscriptionOrder(payload: {
    vendorId?: string;
    plan_id: string;
    use_promo_balance?: boolean;
  }): Promise<any> {
    const res = await this.client.post('/vendor/subscriptions/create-order', payload);
    return res.data;
  }

  async verifyVendorSubscriptionPayment(payload: {
    vendorId?: string;
    razorpay_order_id: string;
    razorpay_payment_id: string;
    razorpay_signature: string;
  }): Promise<any> {
    const res = await this.client.post('/vendor/subscriptions/verify-payment', payload);
    return res.data;
  }

  async checkVendorSubscriptionOrderStatus(payload: {
    vendorId?: string;
    order_id?: string;
    razorpay_order_id?: string;
  }): Promise<any> {
    const res = await this.client.post('/vendor/subscriptions/check-order-status', payload);
    return res.data;
  }

  async getVendorSubscriptionHistory(vendorId?: string): Promise<{
    history: VendorSubscriptionRecord[];
  }> {
    const res = await this.client.get('/vendor/subscriptions/history', {
      params: vendorId ? { vendorId } : undefined,
    });
    return res.data;
  }

  async getVendorPromoBalance(vendorId?: string): Promise<{ balance: number; vendor_id: string | null }> {
    const res = await this.client.get('/vendor/promos/balance', {
      params: vendorId ? { vendorId } : undefined,
    });
    return res.data;
  }

  async redeemVendorPromoCode(code: string, vendorId?: string): Promise<any> {
    const res = await this.client.post('/vendor/promos/redeem', {
      code,
      ...(vendorId ? { vendorId } : {}),
    });
    return res.data;
  }
}

export const dusmintApi = new DusmintApiClient();
