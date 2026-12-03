import { calculateAmounts } from './money';

const fees = { baseFeeInCents: 300_000, deliveryFeeInCents: 1_000_000 };

describe('calculateAmounts', () => {
  it('multiplies the price by the quantity and adds fixed fees once', () => {
    expect(calculateAmounts({ priceInCents: 18_990_000 }, 2, fees)).toEqual({
      productAmountInCents: 37_980_000,
      baseFeeInCents: 300_000,
      deliveryFeeInCents: 1_000_000,
      totalAmountInCents: 39_280_000,
    });
  });

  it('matches the summary screen for one unit ($202.900)', () => {
    expect(
      calculateAmounts({ priceInCents: 18_990_000 }, 1, fees)
        .totalAmountInCents,
    ).toBe(20_290_000);
  });
});
