import { config, delivery, transaction } from '../test/fixtures';
import { initialCheckoutState, type CheckoutState } from './checkoutState';
import {
  loadCheckout,
  restore,
  saveCheckout,
  STORAGE_KEY,
  toPersisted,
} from './persistence';

const inProgress: CheckoutState = {
  ...initialCheckoutState,
  step: 'SUMMARY',
  productId: 'p1',
  quantity: 2,
  delivery,
  card: { brand: 'VISA', lastFour: '4242', installments: 1 },
  cardToken: 'tok_secret',
  config,
};

describe('what is saved', () => {
  it('never includes the card token or the acceptance tokens', () => {
    const saved = JSON.stringify(toPersisted(inProgress));
    expect(saved).not.toContain('tok_secret');
    expect(saved).not.toContain('acc_tok');
    expect(saved).not.toContain('pub_test');
    expect(JSON.parse(saved)).toEqual({
      step: 'SUMMARY',
      productId: 'p1',
      quantity: 2,
      delivery,
      card: { brand: 'VISA', lastFour: '4242', installments: 1 },
      transaction: null,
    });
  });

  it('writes to storage and clears it once the checkout is reset', () => {
    saveCheckout(inProgress);
    expect(sessionStorage.getItem(STORAGE_KEY)).toContain('"step":"SUMMARY"');
    saveCheckout(initialCheckoutState);
    expect(sessionStorage.getItem(STORAGE_KEY)).toBeNull();
  });

  it('keeps working when storage is full or blocked', () => {
    const storage = {
      setItem: jest.fn(() => {
        throw new Error('QuotaExceeded');
      }),
    };
    expect(() =>
      saveCheckout(inProgress, storage as unknown as Storage),
    ).not.toThrow();
  });
});

describe('restore after a reload', () => {
  it.each(['CARD', 'DELIVERY', 'SUMMARY'] as const)(
    'from %s goes back to the card (the token was lost) with the delivery filled',
    (step) => {
      const state = restore({ ...toPersisted(inProgress), step });
      expect(state).toMatchObject({
        step: 'CARD',
        productId: 'p1',
        quantity: 2,
        delivery,
        cardToken: null,
        card: null,
        config: null,
      });
      expect(state?.notice).toBe(
        step === 'CARD' ? null : 'checkout.reenterCard',
      );
    },
  );

  it('from RESULT resumes the transaction', () => {
    const tx = transaction({ paymentStarted: true });
    expect(
      restore({ ...toPersisted(inProgress), step: 'RESULT', transaction: tx }),
    ).toMatchObject({
      step: 'RESULT',
      transaction: tx,
      card: { lastFour: '4242' },
    });
  });

  it('from RESULT without a transaction stays on the product', () => {
    expect(restore({ step: 'RESULT', productId: 'p1' })?.step).toBe('PRODUCT');
    expect(
      restore({ step: 'RESULT', productId: 'p1', transaction: transaction() })
        ?.card,
    ).toBeNull();
  });

  it('from PRODUCT keeps the quantity and fixes invalid ones', () => {
    expect(
      restore({ step: 'PRODUCT', productId: 'p1', quantity: 3 })?.quantity,
    ).toBe(3);
    expect(
      restore({ step: 'PRODUCT', productId: 'p1', quantity: -1 })?.quantity,
    ).toBe(1);
  });

  it.each([
    null,
    'text',
    {},
    { step: 'HACKED', productId: 'p1' },
    { step: 'CARD' },
  ])('ignores invalid data: %j', (saved) => {
    expect(restore(saved)).toBeUndefined();
  });

  it('cleans the checkout that older versions left in localStorage', () => {
    localStorage.setItem(STORAGE_KEY, '{"step":"CARD","productId":"p1"}');
    loadCheckout();
    expect(localStorage.getItem(STORAGE_KEY)).toBeNull();
  });

  it('loads from storage and ignores corrupt JSON', () => {
    sessionStorage.setItem(
      STORAGE_KEY,
      JSON.stringify(toPersisted(inProgress)),
    );
    expect(loadCheckout()?.step).toBe('CARD');
    sessionStorage.setItem(STORAGE_KEY, '{oops');
    expect(loadCheckout()).toBeUndefined();
    sessionStorage.removeItem(STORAGE_KEY);
    expect(loadCheckout()).toBeUndefined();
  });
});
