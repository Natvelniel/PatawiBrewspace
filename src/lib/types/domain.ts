export const GRIND_PROFILES = [
  'Biji Utuh',
  'Giling Kasar',
  'Giling Medium',
  'Giling Halus',
] as const;
export type GrindProfile = (typeof GRIND_PROFILES)[number];

export const ORDER_STATUSES = [
  'Menunggu Pembayaran',
  'Baru',
  'Diproses',
  'Siap Diambil',
  'Dikirim',
  'Selesai',
  'Dibatalkan',
  'Kedaluwarsa',
] as const;
export type OrderStatus = (typeof ORDER_STATUSES)[number];

export const ALLOWED_TRANSITIONS: Record<OrderStatus, readonly OrderStatus[]> = {
  'Menunggu Pembayaran': ['Baru', 'Kedaluwarsa', 'Dibatalkan'],
  Baru: ['Diproses', 'Dibatalkan'],
  Diproses: ['Siap Diambil', 'Dikirim', 'Dibatalkan'],
  'Siap Diambil': ['Selesai'],
  Dikirim: ['Selesai'],
  Selesai: [],
  Dibatalkan: [],
  Kedaluwarsa: [],
};

export const PAYMENT_STATUSES = [
  'unpaid',
  'paid',
  'expired',
  'failed',
  'refunded',
] as const;
export type PaymentStatus = (typeof PAYMENT_STATUSES)[number];

export const MEMBER_STATUSES = [
  'none',
  'pending',
  'active',
  'suspended',
] as const;
export type MemberStatus = (typeof MEMBER_STATUSES)[number];

export const USER_ROLES = ['customer', 'admin', 'owner', 'delivery'] as const;
export type UserRole = (typeof USER_ROLES)[number];

export const COURIER_SERVICES = ['gosend', 'jne_reg', 'jne_yes', 'pickup'] as const;
export type CourierService = (typeof COURIER_SERVICES)[number];

export const FULFILLMENT_TYPES = ['delivery', 'pickup'] as const;
export type FulfillmentType = (typeof FULFILLMENT_TYPES)[number];

export const SHIPPING_METHODS = [
  'self_pickup',
  'in_house',
  'expedition',
] as const;
export type ShippingMethod = (typeof SHIPPING_METHODS)[number];

export const PAYMENT_MODES = ['online', 'cod_pickup'] as const;
export type PaymentMode = (typeof PAYMENT_MODES)[number];

export const STOCK_ADJUST_REASONS = [
  'order_reserve',
  'order_cancel_restock',
  'order_expired_restock',
  'admin_adjust',
  'initial_stock',
] as const;
export type StockAdjustReason = (typeof STOCK_ADJUST_REASONS)[number];

export const NOTIFICATION_CHANNELS = ['whatsapp', 'email'] as const;
export type NotificationChannel = (typeof NOTIFICATION_CHANNELS)[number];

export const NOTIFICATION_STATUSES = [
  'queued',
  'sent',
  'mock_preview',
  'failed',
] as const;
export type NotificationStatus = (typeof NOTIFICATION_STATUSES)[number];

export interface CategoryDto {
  id: string;
  name: string;
  defaultImageUrl: string | null;
  sortOrder: number;
  isActive: boolean;
}

export interface RoastLevelDto {
  id: string;
  name: string;
  defaultImageUrl: string | null;
  sortOrder: number;
  isActive: boolean;
}

export interface ProductVariantDto {
  id: string;
  productId: string;
  sku: string;
  sizeGrams: number;
  weightGrams: number;
  priceRegular: number;
  priceMember: number;
  stock: number;
  isActive: boolean;
  version: number;
}

export interface ProductDto {
  id: string;
  categoryId: string | null;
  roastId: string | null;
  name: string;
  description: string;
  tastingNotes: string;
  imageUrl: string;
  isActive: boolean;
  version: number;
  deletedAt?: string | null;
  variants: ProductVariantDto[];
  subtitle?: string;
  region?: string;
  altitude?: string;
  process?: string;
  flavorNotes?: string[];
  acidityScore?: string;
  bodyScore?: string;
  sweetnessScore?: string;
  cuppingScore?: number;
  roastDateLabel?: string;
  rating?: number;
  badgeTag?: string | null;
  brewMethods?: string[];
}

export interface AdminProductDto extends ProductDto {
  deletedAt: string | null;
}

export interface StoreStatusDto {
  is_open: boolean;
  closed_message: string;
}

export interface ShippingCourierPresetDto {
  enabled: boolean;
  label: string;
  flat_fee: number;
  eta?: string;
  address?: string;
  hours?: string;
}

export interface ShippingConfigDto {
  origin_city: string;
  methods: {
    self_pickup: {
      enabled: boolean;
      label: string;
      flat_fee: number;
      address?: string;
    };
    in_house: {
      enabled: boolean;
      label: string;
      flat_fee: number;
      areas: string[];
    };
    expedition: {
      enabled: boolean;
      label: string;
      base_per_kg: number;
      area_rates_per_kg: Record<string, number>;
    };
  };
  // Legacy/compat courier preset map consumed by checkout UI.
  couriers?: Partial<Record<CourierService, ShippingCourierPresetDto>> & Record<string, ShippingCourierPresetDto | undefined>;
}

export interface PaymentConfigDto {
  allow_cod_pickup: boolean;
  payment_expiry_minutes: number;
}

export interface CatalogResponse {
  categories: CategoryDto[];
  roastLevels: RoastLevelDto[];
  products: ProductDto[];
  storeStatus: StoreStatusDto;
  paymentConfig?: PaymentConfigDto;
  isMemberActive?: boolean;
}

export interface CartItemInput {
  variantId: string;
  grindProfile: GrindProfile;
  qty: number;
}

export interface ShippingQuoteInput {
  items: Array<{ variantId: string; qty: number }>;
  shippingMethod: ShippingMethod;
  shippingAreaCode?: string;
}

export interface ShippingQuoteResult {
  shippingMethod: ShippingMethod;
  shippingCost: number;
  totalWeightGrams: number;
  billableKg: number;
  label: string;
  estimatedNote?: string;
}

export interface CheckoutInput {
  customerName: string;
  customerWa: string;
  shippingMethod: ShippingMethod;
  shippingAddress: string;
  shippingAreaCode?: string;
  paymentMode: PaymentMode;
  note?: string;
  turnstileToken?: string;
  voucherCode?: string;
  fulfillmentType?: FulfillmentType;
  courierService?: CourierService;
  customerEmail?: string;
  destinationCity?: string;
  postalCode?: string;
  isGuest?: boolean;
  paymentChannel?: 'qris' | 'snap';
  items: CartItemInput[];
}

export interface BrewSpaceOrderStepDto {
  id: number;
  title: string;
  subtitle: string;
  time: string;
  status: 'completed' | 'current' | 'pending';
}

export interface VoucherDto {
  code: string;
  discountType: 'nominal' | 'percent';
  discountAmount: number;
  percentValue: number | null;
  minSpend: number;
  description: string;
  maxUses: number | null;
  usedCount: number;
  isActive: boolean;
  expiresAt: string | null;
}

export interface AdminReportsResponse {
  totalRevenue: number;
  completedOrdersCount: number;
  totalOrdersCount: number;
  aov: number;
  totalStockKg: number;
  lowStockCount: number;
  weeklyRevenue: Array<{
    dayLabel: string;
    dateKey: string;
    revenue: number;
    ordersCount: number;
  }>;
}

export interface DeliveryEarningDto {
  id: string;
  orderId: string;
  amount: number;
  status: 'credited' | 'paid_out';
  createdAt: string;
}

export interface DeliveryDashboardResponse {
  courier: {
    id: string;
    fullName: string;
    phoneWa: string | null;
    avatarUrl: string;
    courierVehicle: string;
    courierPlate: string;
    courierStatus: 'available' | 'busy' | 'offline';
  };
  activeOrders: OrderDetail[];
  pendingRoasteryOrders: OrderDetail[];
  historyOrders: OrderDetail[];
  earnings: {
    totalEarnings: number;
    todayEarnings: number;
    completedCount: number;
    recentEntries: DeliveryEarningDto[];
  };
}

export interface OrderItemDetail {
  id: string;
  productId: string;
  variantId: string;
  productNameSnapshot: string;
  sizeGramsSnapshot: number;
  grindProfile: GrindProfile;
  qty: number;
  unitPrice: number;
  lineTotal: number;
}

export interface OrderStatusLogDto {
  id: string;
  fromStatus: OrderStatus | null;
  toStatus: OrderStatus;
  note: string;
  createdAt: string;
}

export interface OrderDetail {
  id: string;
  userId: string | null;
  customerName: string;
  customerWa: string;
  shippingMethod: ShippingMethod;
  shippingAddress: string;
  shippingAreaCode: string | null;
  courierName: string | null;
  trackingNumber: string | null;
  isMemberPricing: boolean;
  subtotal: number;
  shippingCost: number;
  discountTotal: number;
  grandTotal: number;
  status: OrderStatus;
  paymentStatus: PaymentStatus;
  paymentProvider: string | null;
  paymentRef: string | null;
  paymentUrl: string | null;
  expiresAt: string | null;
  paidAt: string | null;
  note: string;
  cancelReason: string | null;
  createdAt: string;
  updatedAt: string;
  items: OrderItemDetail[];
  statusLogs?: OrderStatusLogDto[];
  canSimulate?: boolean;
  fulfillmentType?: FulfillmentType;
  courierService?: CourierService;
  customerEmail?: string;
  destinationCity?: string | null;
  postalCode?: string | null;
  isGuest?: boolean;
  voucherCode?: string | null;
  readyForDelivery?: boolean;
  handedOverAt?: string | null;
  pickedUpAt?: string | null;
  deliveredAt?: string | null;
  assignedCourierId?: string | null;
  pickupPin?: string | null;
  ppnAmount?: number;
  courierCommission?: number;
  qrString?: string | null;
  steps?: BrewSpaceOrderStepDto[];
}

export interface UserProfileDto {
  id: string;
  email: string;
  fullName: string;
  phoneWa: string | null;
  role: UserRole;
  memberStatus: MemberStatus;
  memberTier: string;
  businessName: string | null;
  emailConfirmed?: boolean;
  loyaltyPoints?: number;
  avatarUrl?: string | null;
  courierVehicle?: string | null;
  courierPlate?: string | null;
  courierStatus?: 'available' | 'busy' | 'offline';
}

export interface StockMovementDto {
  id: string;
  variantId: string;
  sku?: string;
  productName?: string;
  sizeGrams?: number;
  orderId: string | null;
  delta: number;
  balanceAfter: number;
  reason: StockAdjustReason;
  note: string;
  actorId: string | null;
  actorEmail?: string | null;
  createdAt: string;
}

export interface LowStockVariantDto {
  id: string;
  productId: string;
  productName: string;
  sku: string;
  sizeGrams: number;
  stock: number;
}

export interface AdminOverviewDto {
  pendingOrdersCount: number;
  processingOrdersCount: number;
  pendingMembersCount: number;
  lowStockVariants: LowStockVariantDto[];
  todayOrderCount: number;
  todayPaidRevenue: number;
  storeStatus: StoreStatusDto;
}

export interface AdminMemberDto extends UserProfileDto {
  approvedBy: string | null;
  approvedAt: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface AdminProductsResponse {
  products: AdminProductDto[];
  categories: CategoryDto[];
  roastLevels: RoastLevelDto[];
}

export interface AdminSettingsResponse {
  storeStatus: StoreStatusDto;
  paymentConfig: PaymentConfigDto;
  shippingConfig: ShippingConfigDto | null;
}

export interface NotificationLogDto {
  id: string;
  orderId: string | null;
  channel: NotificationChannel;
  driver: string;
  recipient: string;
  templateKey: string;
  messageBody: string;
  status: NotificationStatus;
  metadata: Record<string, unknown>;
  createdAt: string;
}
