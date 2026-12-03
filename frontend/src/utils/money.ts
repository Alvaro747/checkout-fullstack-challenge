/** Pesos colombianos sin decimales: 18_990_000 centavos → «$189.900». */
export function formatCOP(cents: number): string {
  const pesos = Math.round(cents / 100);
  const sign = pesos < 0 ? '-' : '';
  const grouped = String(Math.abs(pesos)).replace(/\B(?=(\d{3})+(?!\d))/g, '.');
  return `${sign}$${grouped}`;
}

export interface Fees {
  baseFeeInCents: number;
  deliveryFeeInCents: number;
}

export interface OrderTotals {
  productAmountInCents: number;
  baseFeeInCents: number;
  deliveryFeeInCents: number;
  totalAmountInCents: number;
}

/** Solo para mostrar el resumen: el monto que se cobra lo calcula el backend. */
export function orderTotals(
  priceInCents: number,
  quantity: number,
  fees: Fees,
): OrderTotals {
  const productAmountInCents = priceInCents * quantity;
  return {
    productAmountInCents,
    baseFeeInCents: fees.baseFeeInCents,
    deliveryFeeInCents: fees.deliveryFeeInCents,
    totalAmountInCents:
      productAmountInCents + fees.baseFeeInCents + fees.deliveryFeeInCents,
  };
}
