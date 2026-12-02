import { formatCOP, orderTotals } from './money';

describe('formatCOP', () => {
  it.each([
    [18_990_000, '$189.900'],
    [300_000, '$3.000'],
    [0, '$0'],
    [100_000_000_000, '$1.000.000.000'],
    [-300_000, '-$3.000'],
  ])('%d → %s', (cents, text) => {
    expect(formatCOP(cents)).toBe(text);
  });
});

describe('orderTotals', () => {
  it('multiplies the price by the quantity and adds the fixed fees once', () => {
    expect(
      orderTotals(18_990_000, 2, {
        baseFeeInCents: 300_000,
        deliveryFeeInCents: 1_000_000,
      }),
    ).toEqual({
      productAmountInCents: 37_980_000,
      baseFeeInCents: 300_000,
      deliveryFeeInCents: 1_000_000,
      totalAmountInCents: 39_280_000,
    });
  });
});
