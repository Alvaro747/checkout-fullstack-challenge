import type { Delivery } from '../../domain/delivery';
import type { Delivery as DeliveryRow } from '../../generated/prisma/client';

/** Fila de la BD → modelo del dominio. */
export const toDelivery = (row: DeliveryRow): Delivery => ({
  id: row.id,
  transactionId: row.transactionId,
  productId: row.productId,
  customerId: row.customerId,
  recipientName: row.recipientName,
  phoneNumber: row.phoneNumber,
  addressLine: row.addressLine,
  city: row.city,
  region: row.region,
  postalCode: row.postalCode,
  status: row.status,
  statusReason: row.statusReason,
});
