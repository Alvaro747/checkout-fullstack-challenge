import { aProduct } from '../application/testing/fakes';
import {
  calculateAmounts,
  deliveryOutcome,
  ensurePayable,
  ensureStock,
  isFinal,
  needsStatusSync,
  Transaction,
} from './models';

const fees = { baseFeeInCents: 300_000, deliveryFeeInCents: 1_000_000 };

const aTransaction = (overrides: Partial<Transaction> = {}) =>
  ({
    status: 'PENDING',
    paymentStartedAt: null,
    ...overrides,
  }) as Transaction;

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

describe('ensureStock', () => {
  const product = aProduct({ stock: 2 });

  it('accepts a quantity up to the available stock', () => {
    expect(ensureStock(product, 2).isOk()).toBe(true);
  });

  it('rejects with OUT_OF_STOCK reporting available and requested units', () => {
    expect(ensureStock(product, 3)._unsafeUnwrapErr()).toEqual({
      type: 'OUT_OF_STOCK',
      available: 2,
      requested: 3,
    });
  });
});

describe('isFinal', () => {
  it.each([
    ['PENDING', false],
    ['APPROVED', true],
    ['DECLINED', true],
    ['VOIDED', true],
    ['ERROR', true],
  ] as const)('%s -> %s', (status, expected) => {
    expect(isFinal(status)).toBe(expected);
  });
});

describe('deliveryOutcome', () => {
  it('assigns the delivery when the payment is approved and stock was reserved', () => {
    expect(deliveryOutcome('APPROVED', true)).toEqual({
      status: 'ASSIGNED',
      reason: null,
    });
  });

  it('puts the delivery ON_HOLD when it was paid but sold out (edge case)', () => {
    expect(deliveryOutcome('APPROVED', false)).toEqual({
      status: 'ON_HOLD',
      reason: 'Sin stock al confirmar el pago; requiere reembolso.',
    });
  });

  it.each(['DECLINED', 'VOIDED', 'ERROR'] as const)(
    'cancels the delivery when the payment is %s',
    (status) => {
      expect(deliveryOutcome(status, false).status).toBe('CANCELLED');
    },
  );
});

describe('ensurePayable', () => {
  it('accepts a PENDING transaction whose payment has not started', () => {
    expect(ensurePayable(aTransaction()).isOk()).toBe(true);
  });

  it('rejects a final transaction with its status', () => {
    expect(
      ensurePayable(aTransaction({ status: 'APPROVED' }))._unsafeUnwrapErr(),
    ).toEqual({ type: 'TRANSACTION_NOT_PENDING', status: 'APPROVED' });
  });

  it('rejects a transaction whose payment already started', () => {
    expect(
      ensurePayable(
        aTransaction({ paymentStartedAt: new Date() }),
      )._unsafeUnwrapErr(),
    ).toEqual({ type: 'PAYMENT_IN_PROGRESS' });
  });
});

describe('needsStatusSync', () => {
  it('is true only for PENDING transactions whose payment started', () => {
    expect(needsStatusSync(aTransaction())).toBe(false);
    expect(
      needsStatusSync(aTransaction({ paymentStartedAt: new Date() })),
    ).toBe(true);
    expect(
      needsStatusSync(
        aTransaction({ status: 'APPROVED', paymentStartedAt: new Date() }),
      ),
    ).toBe(false);
  });
});
