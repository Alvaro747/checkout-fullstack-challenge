/** Montos en centavos (enteros) para evitar errores de redondeo. */
export const CURRENCY = 'COP';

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

/** Montos de la compra: producto = precio × cantidad; las tarifas son fijas por compra. */
export const calculateAmounts = (
  product: { priceInCents: number },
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
