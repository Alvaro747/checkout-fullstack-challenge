/** Contrato con la API (ver Swagger en /api/docs). */

export interface Product {
  id: string;
  sku: string;
  name: string;
  description: string;
  imageUrl: string;
  priceInCents: number;
  currency: string;
  stock: number;
}

export interface Stock {
  productId: string;
  stock: number;
  available: boolean;
}

/** Departamento con sus municipios (DIVIPOLA del DANE, GET /locations). */
export interface Department {
  code: string;
  name: string;
  cities: { code: string; name: string }[];
}

export interface CheckoutConfig {
  currency: string;
  fees: { baseFeeInCents: number; deliveryFeeInCents: number };
  publicKey: string;
  cardTokenizationUrl: string;
  acceptance: {
    acceptanceToken: string;
    acceptancePermalink: string;
    personalAuthToken: string;
    personalAuthPermalink: string;
  };
}

export type TransactionStatus =
  'PENDING' | 'APPROVED' | 'DECLINED' | 'VOIDED' | 'ERROR';
export type DeliveryStatus = 'PENDING' | 'ASSIGNED' | 'ON_HOLD' | 'CANCELLED';

export interface Transaction {
  id: string;
  reference: string;
  status: TransactionStatus;
  statusMessage: string | null;
  paymentStarted: boolean;
  productId: string;
  customerId: string;
  quantity: number;
  amounts: {
    productAmountInCents: number;
    baseFeeInCents: number;
    deliveryFeeInCents: number;
    totalAmountInCents: number;
    currency: string;
  };
  card: { brand: string; lastFour: string } | null;
  delivery: {
    id: string;
    status: DeliveryStatus;
    statusReason: string | null;
    addressLine: string;
    city: string;
    region: string;
  };
  createdAt: string;
  finalizedAt: string | null;
}

export interface CreateTransactionBody {
  productId: string;
  quantity: number;
  customer: { email: string; fullName: string; phoneNumber: string };
  delivery: { addressLine: string; city: string; region: string };
}

export interface PayTransactionBody {
  cardToken: string;
  installments: number;
  acceptanceToken: string;
  personalAuthToken: string;
}

/** Códigos del catálogo de errores de la API más los que genera el propio front. */
export type ErrorCode =
  | 'VALIDATION_ERROR'
  | 'PRODUCT_NOT_FOUND'
  | 'TRANSACTION_NOT_FOUND'
  | 'OUT_OF_STOCK'
  | 'TRANSACTION_NOT_PENDING'
  | 'PAYMENT_IN_PROGRESS'
  | 'PAYMENT_DATA_REJECTED'
  | 'PAYMENT_GATEWAY_UNAVAILABLE'
  | 'TOO_MANY_REQUESTS'
  | 'NOT_FOUND'
  | 'INTERNAL_ERROR'
  | 'NETWORK_ERROR'
  | 'CARD_TOKENIZATION_FAILED';

/** Error serializable que viaja por Redux. */
export interface AppError {
  code: ErrorCode;
  message: string;
  details?: Record<string, unknown>;
  retryAfterSeconds?: number;
}

export const isFinal = (status: TransactionStatus): boolean =>
  status !== 'PENDING';
