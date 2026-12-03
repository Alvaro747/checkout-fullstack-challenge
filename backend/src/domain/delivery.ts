import type { FinalTransactionStatus } from './transaction';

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
