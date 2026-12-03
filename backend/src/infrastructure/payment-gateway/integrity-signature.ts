import { createHash } from 'node:crypto';

/**
 * Firma de integridad del cobro: SHA256(reference + amount_in_cents + currency + integrity_key).
 * Se calcula solo en el servidor: la llave de integridad nunca sale de él.
 */
export const integritySignature = (
  charge: { reference: string; amountInCents: number; currency: string },
  integrityKey: string,
): string =>
  createHash('sha256')
    .update(
      `${charge.reference}${charge.amountInCents}${charge.currency}${integrityKey}`,
    )
    .digest('hex');
