import { err, ok, Result } from 'neverthrow';
import {
  DomainError,
  outOfStock,
  paymentInProgress,
  transactionNotPending,
} from './errors';

/**
 * Modelos y reglas del negocio. TypeScript puro: no importa Nest, Prisma ni nada de infraestructura.
 * Los montos siempre van en centavos (enteros) para evitar errores de redondeo.
 */

export const CURRENCY = 'COP';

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

export interface Customer {
  id: string;
  email: string;
  fullName: string;
  phoneNumber: string;
}

export const TRANSACTION_STATUSES = [
  'PENDING',
  'APPROVED',
  'DECLINED',
  'VOIDED',
  'ERROR',
] as const;
export type TransactionStatus = (typeof TRANSACTION_STATUSES)[number];
export type FinalTransactionStatus = Exclude<TransactionStatus, 'PENDING'>;

export const DELIVERY_STATUSES = [
  'PENDING',
  'ASSIGNED',
  'ON_HOLD',
  'CANCELLED',
] as const;
export type DeliveryStatus = (typeof DELIVERY_STATUSES)[number];

export interface Delivery {
  id: string;
  transactionId: string;
  productId: string;
  customerId: string;
  recipientName: string;
  phoneNumber: string;
  addressLine: string;
  city: string;
  region: string;
  postalCode: string | null;
  status: DeliveryStatus;
  statusReason: string | null;
}

export interface Amounts {
  productAmountInCents: number;
  baseFeeInCents: number;
  deliveryFeeInCents: number;
  totalAmountInCents: number;
}

export interface Fees {
  baseFeeInCents: number;
  deliveryFeeInCents: number;
}

export interface Card {
  brand: string;
  lastFour: string;
}

export interface Transaction extends Amounts {
  id: string;
  reference: string;
  productId: string;
  customerId: string;
  quantity: number;
  currency: string;
  status: TransactionStatus;
  statusMessage: string | null;
  gatewayTransactionId: string | null;
  paymentStartedAt: Date | null;
  card: Card | null;
  createdAt: Date;
  finalizedAt: Date | null;
  delivery: Delivery;
}

/** Montos de la compra: producto = precio × cantidad; las tarifas son fijas por compra. */
export const calculateAmounts = (
  product: Pick<Product, 'priceInCents'>,
  quantity: number,
  fees: Fees,
): Amounts => {
  const productAmountInCents = product.priceInCents * quantity;
  return {
    productAmountInCents,
    baseFeeInCents: fees.baseFeeInCents,
    deliveryFeeInCents: fees.deliveryFeeInCents,
    totalAmountInCents:
      productAmountInCents + fees.baseFeeInCents + fees.deliveryFeeInCents,
  };
};

/** Hay stock suficiente para la cantidad pedida. */
export const ensureStock = (
  product: Product,
  quantity: number,
): Result<Product, DomainError> =>
  product.stock >= quantity
    ? ok(product)
    : err(outOfStock(product.stock, quantity));

export const isFinal = (
  status: TransactionStatus,
): status is FinalTransactionStatus => status !== 'PENDING';

/**
 * Cómo queda la entrega según el resultado del pago.
 * APPROVED con stock descontado → ASSIGNED; APPROVED pero agotado → ON_HOLD (requiere reembolso);
 * cualquier otro resultado → CANCELLED.
 */
export const deliveryOutcome = (
  status: FinalTransactionStatus,
  stockReserved: boolean,
): { status: DeliveryStatus; reason: string | null } => {
  if (status !== 'APPROVED') {
    return { status: 'CANCELLED', reason: 'El pago no fue aprobado.' };
  }
  return stockReserved
    ? { status: 'ASSIGNED', reason: null }
    : {
        status: 'ON_HOLD',
        reason: 'Sin stock al confirmar el pago; requiere reembolso.',
      };
};

/** Se puede iniciar el cobro solo si la transacción sigue PENDING y nadie lo inició antes. */
export const ensurePayable = (
  transaction: Transaction,
): Result<Transaction, DomainError> => {
  if (isFinal(transaction.status)) {
    return err(transactionNotPending(transaction.status));
  }
  if (transaction.paymentStartedAt) {
    return err(paymentInProgress());
  }
  return ok(transaction);
};

/** Hay que preguntar a la pasarela solo si el cobro se inició y todavía no hay resultado final. */
export const needsStatusSync = (transaction: Transaction): boolean =>
  transaction.status === 'PENDING' && transaction.paymentStartedAt !== null;
