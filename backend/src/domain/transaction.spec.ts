import {
  ensurePayable,
  isFinal,
  needsStatusSync,
  Transaction,
} from './transaction';

const aTransaction = (overrides: Partial<Transaction> = {}) =>
  ({
    status: 'PENDING',
    paymentStartedAt: null,
    ...overrides,
  }) as Transaction;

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
