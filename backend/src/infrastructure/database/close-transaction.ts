import { deliveryOutcome } from '../../domain/delivery';
import { FinalTransactionStatus } from '../../domain/transaction';
import type { Prisma } from '../../generated/prisma/client';
import { withDelivery, type TransactionRow } from './transaction.mapper';

export interface CloseResult {
  row: TransactionRow;
  /** false si otra consulta ya la había cerrado (cierre idempotente). */
  closedNow: boolean;
  stockReserved: boolean;
}

/**
 * Cierra una transacción dentro de una transacción de PostgreSQL: estado final, stock y entrega
 * se confirman juntos o no se confirma nada.
 */
export async function closeTransaction(
  db: Prisma.TransactionClient,
  id: string,
  status: FinalTransactionStatus,
  statusMessage: string | null,
): Promise<CloseResult> {
  const reread = () =>
    db.transaction.findUniqueOrThrow({ where: { id }, include: withDelivery });

  // 1. Cierra el estado solo si sigue PENDING. Con dos consultas simultáneas, PostgreSQL
  //    bloquea la fila y la segunda ve count = 0: el cierre es idempotente.
  const closed = await db.transaction.updateMany({
    where: { id, status: 'PENDING' },
    data: { status, statusMessage, finalizedAt: new Date() },
  });
  if (closed.count === 0) {
    return { row: await reread(), closedNow: false, stockReserved: false };
  }

  // 2. Si se aprobó, descuenta el stock solo si alcanza (nunca queda negativo).
  const { productId, quantity } = await db.transaction.findUniqueOrThrow({
    where: { id },
  });
  const stockReserved =
    status === 'APPROVED' &&
    (
      await db.product.updateMany({
        where: { id: productId, stock: { gte: quantity } },
        data: { stock: { decrement: quantity } },
      })
    ).count === 1;

  // 3. La entrega queda según el resultado.
  const outcome = deliveryOutcome(status, stockReserved);
  await db.delivery.update({
    where: { transactionId: id },
    data: { status: outcome.status, statusReason: outcome.reason },
  });

  return { row: await reread(), closedNow: true, stockReserved };
}
