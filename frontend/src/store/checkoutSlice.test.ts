import { api, ApiError } from '../services/api';
import * as tokenizer from '../services/cardTokenizer';
import { config, delivery, product, transaction } from '../test/fixtures';
import { createStore } from '.';
import {
  checkoutClosed,
  checkoutReset,
  confirmationDismissed,
  deliveryChanged,
  deliverySubmitted,
  errorDismissed,
  finishCheckout,
  initialCheckoutState,
  loadConfig,
  noticeDismissed,
  openCheckout,
  payOrder,
  pollTimedOut,
  pollTransaction,
  quantityChanged,
  retryWithAnotherCard,
  stepChanged,
  submitCard,
  type CheckoutState,
} from './checkoutSlice';

afterEach(() => jest.restoreAllMocks());

const card = {
  number: '4242424242424242',
  expiry: '08/28',
  cvc: '123',
  holder: 'Ana Gómez',
  installments: 3,
};
const readyToPay: Partial<CheckoutState> = {
  step: 'SUMMARY',
  productId: product.id,
  quantity: 1,
  delivery,
  card: { brand: 'VISA', lastFour: '4242', installments: 1 },
  cardToken: 'tok_1',
  config,
};

const store = (checkout: Partial<CheckoutState> = {}) =>
  createStore({ checkout: { ...initialCheckoutState, ...checkout } }, false);
const state = (s: ReturnType<typeof store>) => s.getState().checkout;

describe('openCheckout', () => {
  it('loads the config and opens the card step', async () => {
    jest.spyOn(api, 'getCheckoutConfig').mockResolvedValue(config);
    const s = store();
    const pending = s.dispatch(
      openCheckout({ productId: product.id, quantity: 2 }),
    );
    expect(state(s)).toMatchObject({
      busy: true,
      productId: product.id,
      quantity: 2,
    });
    await pending;
    expect(state(s)).toMatchObject({ busy: false, step: 'CARD', config });
  });

  it('stays on the product with an error when the gateway is down', async () => {
    jest
      .spyOn(api, 'getCheckoutConfig')
      .mockRejectedValue(new ApiError('PAYMENT_GATEWAY_UNAVAILABLE', 'x', 502));
    const s = store();
    await s.dispatch(openCheckout({ productId: product.id, quantity: 1 }));
    expect(state(s)).toMatchObject({
      step: 'PRODUCT',
      busy: false,
      error: { code: 'PAYMENT_GATEWAY_UNAVAILABLE' },
    });
  });

  it('drops an unpaid transaction from another product or quantity', async () => {
    jest.spyOn(api, 'getCheckoutConfig').mockResolvedValue(config);
    const s = store({ productId: 'other', transaction: transaction() });
    await s.dispatch(openCheckout({ productId: product.id, quantity: 1 }));
    expect(state(s).transaction).toBeNull();

    const same = store({
      productId: product.id,
      quantity: 1,
      transaction: transaction(),
    });
    await same.dispatch(openCheckout({ productId: product.id, quantity: 1 }));
    expect(state(same).transaction).not.toBeNull();
  });
});

describe('loadConfig (after a reload)', () => {
  it('stores the config', async () => {
    jest.spyOn(api, 'getCheckoutConfig').mockResolvedValue(config);
    const s = store({ step: 'CARD', productId: product.id });
    await s.dispatch(loadConfig());
    expect(state(s).config).toEqual(config);
  });

  it('closes the modal if the gateway is down', async () => {
    jest
      .spyOn(api, 'getCheckoutConfig')
      .mockRejectedValue(new ApiError('NETWORK_ERROR', 'x'));
    const s = store({ step: 'CARD', productId: product.id });
    await s.dispatch(loadConfig());
    expect(state(s)).toMatchObject({
      step: 'PRODUCT',
      error: { code: 'NETWORK_ERROR' },
    });
  });
});

describe('submitCard', () => {
  it('tokenizes the card and keeps only brand, last four and installments', async () => {
    const tokenize = jest
      .spyOn(tokenizer, 'tokenizeCard')
      .mockResolvedValue({ token: 'tok_9', brand: null, lastFour: '' });
    const s = store({ step: 'CARD', config, notice: 'x' });
    const pending = s.dispatch(submitCard(card));
    expect(state(s).busy).toBe(true);
    await pending;
    expect(tokenize).toHaveBeenCalledWith(
      { url: config.cardTokenizationUrl, publicKey: config.publicKey },
      card,
    );
    expect(state(s)).toMatchObject({
      step: 'DELIVERY',
      busy: false,
      cardToken: 'tok_9',
      card: { brand: 'VISA', lastFour: '4242', installments: 3 },
      notice: null,
    });
    expect(JSON.stringify(state(s))).not.toContain(card.number);
  });

  it('shows the gateway rejection on the card field', async () => {
    jest
      .spyOn(tokenizer, 'tokenizeCard')
      .mockRejectedValue(
        new ApiError('CARD_TOKENIZATION_FAILED', 'No aceptada'),
      );
    const s = store({ step: 'CARD', config });
    await s.dispatch(submitCard(card));
    expect(state(s)).toMatchObject({
      step: 'CARD',
      cardError: 'No aceptada',
      error: null,
    });
  });

  it('shows other failures as a general error (also without config)', async () => {
    const s = store({ step: 'CARD' });
    await s.dispatch(submitCard(card));
    expect(state(s)).toMatchObject({
      step: 'CARD',
      cardError: null,
      error: { code: 'PAYMENT_GATEWAY_UNAVAILABLE' },
    });
  });
});

describe('payOrder', () => {
  const approved = transaction({ status: 'APPROVED', paymentStarted: true });
  const fresh = {
    ...config,
    acceptance: {
      ...config.acceptance,
      acceptanceToken: 'acc_new',
      personalAuthToken: 'auth_new',
    },
  };
  beforeEach(() =>
    jest.spyOn(api, 'getCheckoutConfig').mockResolvedValue(fresh),
  );

  it('creates the transaction, pays it with the card token and fresh acceptance tokens', async () => {
    const create = jest
      .spyOn(api, 'createTransaction')
      .mockResolvedValue(transaction());
    const pay = jest
      .spyOn(api, 'payTransaction')
      .mockResolvedValue(transaction({ paymentStarted: true }));
    const s = store(readyToPay);
    const pending = s.dispatch(payOrder());
    expect(state(s).busy).toBe(true);
    await pending;
    expect(create).toHaveBeenCalledWith({
      productId: product.id,
      quantity: 1,
      customer: {
        email: 'ana@correo.co',
        fullName: 'Ana Gómez',
        phoneNumber: '3001234567',
      },
      delivery: {
        addressLine: 'Cl. 10 #5-20, apto 301',
        city: 'Bogotá',
        region: 'Cundinamarca',
      },
    });
    expect(pay).toHaveBeenCalledWith(transaction().id, {
      cardToken: 'tok_1',
      installments: 1,
      acceptanceToken: 'acc_new',
      personalAuthToken: 'auth_new',
    });
    expect(state(s)).toMatchObject({
      step: 'RESULT',
      busy: false,
      pollTimedOut: false,
    });
  });

  it('reuses a transaction created earlier whose payment failed to send', async () => {
    const create = jest.spyOn(api, 'createTransaction');
    jest.spyOn(api, 'payTransaction').mockResolvedValue(approved);
    const s = store({ ...readyToPay, transaction: transaction() });
    await s.dispatch(payOrder());
    expect(create).not.toHaveBeenCalled();
    expect(state(s).transaction?.status).toBe('APPROVED');
  });

  it('creates a new transaction after a declined one', async () => {
    const create = jest
      .spyOn(api, 'createTransaction')
      .mockResolvedValue(transaction({ id: 'new' }));
    jest.spyOn(api, 'payTransaction').mockResolvedValue(approved);
    const s = store({
      ...readyToPay,
      transaction: transaction({ status: 'DECLINED' }),
    });
    await s.dispatch(payOrder());
    expect(create).toHaveBeenCalled();
  });

  it('never charges twice: if the payment was already sent it only reads the status', async () => {
    const pay = jest.spyOn(api, 'payTransaction');
    jest.spyOn(api, 'getTransaction').mockResolvedValue(approved);
    const s = store({
      ...readyToPay,
      transaction: transaction({ paymentStarted: true }),
    });
    await s.dispatch(payOrder());
    expect(pay).not.toHaveBeenCalled();
    expect(state(s)).toMatchObject({ step: 'RESULT', transaction: approved });
  });

  it.each(['PAYMENT_IN_PROGRESS', 'TRANSACTION_NOT_PENDING'] as const)(
    'on %s (double click, another tab) shows the real status',
    async (code) => {
      jest
        .spyOn(api, 'payTransaction')
        .mockRejectedValue(new ApiError(code, 'x', 409));
      jest.spyOn(api, 'getTransaction').mockResolvedValue(approved);
      const s = store({ ...readyToPay, transaction: transaction() });
      await s.dispatch(payOrder());
      expect(state(s)).toMatchObject({ step: 'RESULT', transaction: approved });
    },
  );

  it('keeps the created transaction when the payment request fails, to retry it', async () => {
    jest.spyOn(api, 'createTransaction').mockResolvedValue(transaction());
    jest
      .spyOn(api, 'payTransaction')
      .mockRejectedValue(new ApiError('NETWORK_ERROR', 'x'));
    const s = store(readyToPay);
    await s.dispatch(payOrder());
    expect(state(s)).toMatchObject({
      step: 'SUMMARY',
      busy: false,
      transaction: { id: transaction().id },
      error: { code: 'NETWORK_ERROR' },
    });
  });

  it('on OUT_OF_STOCK goes back to the product, adjusts the quantity and refreshes the stock', async () => {
    jest
      .spyOn(api, 'createTransaction')
      .mockRejectedValue(
        new ApiError('OUT_OF_STOCK', 'x', 409, { available: 2, requested: 5 }),
      );
    const stock = jest
      .spyOn(api, 'getStock')
      .mockResolvedValue({ productId: product.id, stock: 2, available: true });
    const s = store({ ...readyToPay, quantity: 5 });
    await s.dispatch(payOrder());
    expect(stock).toHaveBeenCalledWith(product.id);
    expect(state(s)).toMatchObject({
      step: 'PRODUCT',
      quantity: 2,
      transaction: null,
      error: {
        code: 'OUT_OF_STOCK',
        message:
          'Solo quedan 2 unidades. Ajustamos la cantidad; no se hizo ningún cobro.',
      },
    });
  });

  it.each([
    [
      1,
      'Solo quedan 1 unidad. Ajustamos la cantidad; no se hizo ningún cobro.',
    ],
    [0, 'Se agotó este producto mientras comprabas. No se hizo ningún cobro.'],
    [
      undefined,
      'Se agotó este producto mientras comprabas. No se hizo ningún cobro.',
    ],
  ])('OUT_OF_STOCK with %s available', async (available, message) => {
    jest
      .spyOn(api, 'createTransaction')
      .mockRejectedValue(
        new ApiError(
          'OUT_OF_STOCK',
          'x',
          409,
          available === undefined ? undefined : { available },
        ),
      );
    jest
      .spyOn(api, 'getStock')
      .mockResolvedValue({ productId: product.id, stock: 0, available: false });
    const s = store({ ...readyToPay, quantity: 3 });
    await s.dispatch(payOrder());
    expect(state(s).error?.message).toBe(message);
    expect(state(s).quantity).toBe(1);
  });

  it('on PAYMENT_DATA_REJECTED asks for the card again and drops the transaction', async () => {
    jest
      .spyOn(api, 'payTransaction')
      .mockRejectedValue(new ApiError('PAYMENT_DATA_REJECTED', 'x', 422));
    const s = store({ ...readyToPay, transaction: transaction() });
    await s.dispatch(payOrder());
    expect(state(s)).toMatchObject({
      step: 'CARD',
      transaction: null,
      card: null,
      cardToken: null,
      delivery,
    });
    expect(state(s).cardError).toContain('no se hizo ningún cobro');
  });

  it('on TRANSACTION_NOT_FOUND drops the stale transaction', async () => {
    jest
      .spyOn(api, 'payTransaction')
      .mockRejectedValue(new ApiError('TRANSACTION_NOT_FOUND', 'x', 404));
    const s = store({ ...readyToPay, transaction: transaction() });
    await s.dispatch(payOrder());
    expect(state(s)).toMatchObject({
      transaction: null,
      error: { code: 'TRANSACTION_NOT_FOUND' },
    });
  });

  it('does not create anything if the payment system is down', async () => {
    jest
      .spyOn(api, 'getCheckoutConfig')
      .mockRejectedValue(new ApiError('PAYMENT_GATEWAY_UNAVAILABLE', 'x', 502));
    const create = jest.spyOn(api, 'createTransaction');
    const s = store(readyToPay);
    await s.dispatch(payOrder());
    expect(create).not.toHaveBeenCalled();
    expect(state(s)).toMatchObject({
      step: 'SUMMARY',
      error: { code: 'PAYMENT_GATEWAY_UNAVAILABLE' },
    });
  });

  it('fails safely if data is missing (e.g. no token)', async () => {
    const s = store({ ...readyToPay, cardToken: null });
    await s.dispatch(payOrder());
    expect(state(s).error?.code).toBe('INTERNAL_ERROR');
  });
});

describe('pollTransaction', () => {
  it('updates the transaction', async () => {
    jest
      .spyOn(api, 'getTransaction')
      .mockResolvedValue(transaction({ status: 'APPROVED' }));
    const s = store({ step: 'RESULT', transaction: transaction() });
    await s.dispatch(pollTransaction());
    expect(state(s).transaction?.status).toBe('APPROVED');
  });

  it('resets silently when the transaction no longer exists', async () => {
    jest
      .spyOn(api, 'getTransaction')
      .mockRejectedValue(new ApiError('TRANSACTION_NOT_FOUND', 'x', 404));
    const s = store({
      step: 'RESULT',
      productId: product.id,
      transaction: transaction(),
    });
    await s.dispatch(pollTransaction());
    expect(state(s)).toEqual(initialCheckoutState);
  });

  it('keeps the state on a transient error (the next poll retries)', async () => {
    jest
      .spyOn(api, 'getTransaction')
      .mockRejectedValue(new ApiError('NETWORK_ERROR', 'x'));
    const s = store({ step: 'RESULT', transaction: transaction() });
    await s.dispatch(pollTransaction());
    expect(state(s).step).toBe('RESULT');
  });

  it('fails without a transaction', async () => {
    const s = store();
    const result = await s.dispatch(pollTransaction());
    expect(result.type).toBe('checkout/poll/rejected');
  });
});

describe('finishCheckout', () => {
  it('clears the checkout, leaves a confirmation and refreshes the stock', async () => {
    const stock = jest
      .spyOn(api, 'getStock')
      .mockResolvedValue({ productId: product.id, stock: 11, available: true });
    const tx = transaction({ status: 'APPROVED' });
    const s = store({ ...readyToPay, step: 'RESULT', transaction: tx });
    await s.dispatch(finishCheckout());
    expect(stock).toHaveBeenCalledWith(product.id);
    expect(state(s)).toEqual({
      ...initialCheckoutState,
      confirmation: { productId: product.id, reference: tx.reference },
    });
  });

  it('does not confirm a declined purchase', async () => {
    jest
      .spyOn(api, 'getStock')
      .mockResolvedValue({ productId: product.id, stock: 12, available: true });
    const s = store({
      ...readyToPay,
      step: 'RESULT',
      transaction: transaction({ status: 'DECLINED' }),
    });
    await s.dispatch(finishCheckout());
    expect(state(s).confirmation).toBeNull();
  });

  it('works without a product', async () => {
    const s = store();
    await s.dispatch(finishCheckout());
    expect(state(s)).toEqual(initialCheckoutState);
  });
});

describe('reducers', () => {
  it('quantityChanged switches product only from the product step', () => {
    const s = store({ productId: 'old', transaction: transaction() });
    s.dispatch(quantityChanged({ productId: product.id, quantity: 3 }));
    expect(state(s)).toMatchObject({
      productId: product.id,
      quantity: 3,
      transaction: null,
    });

    const busy = store({ step: 'RESULT', productId: 'old', quantity: 1 });
    busy.dispatch(quantityChanged({ productId: product.id, quantity: 3 }));
    expect(state(busy)).toMatchObject({ productId: 'old', quantity: 1 });
  });

  it('deliverySubmitted goes to the summary, or back to the card without a token', () => {
    const s = store({ ...readyToPay, step: 'DELIVERY' });
    s.dispatch(deliverySubmitted(delivery));
    expect(state(s).step).toBe('SUMMARY');

    const noToken = store({ step: 'DELIVERY' });
    noToken.dispatch(deliverySubmitted(delivery));
    expect(state(noToken)).toMatchObject({
      step: 'CARD',
      notice: 'Por seguridad, vuelve a ingresar los datos de tu tarjeta.',
    });
  });

  it('stepChanged drops an unpaid transaction but keeps a sent one', () => {
    const s = store({ ...readyToPay, transaction: transaction() });
    s.dispatch(stepChanged('DELIVERY'));
    expect(state(s)).toMatchObject({ step: 'DELIVERY', transaction: null });

    const sent = store({
      ...readyToPay,
      transaction: transaction({ paymentStarted: true }),
    });
    sent.dispatch(stepChanged('CARD'));
    expect(state(sent).transaction).not.toBeNull();
  });

  it('retryWithAnotherCard keeps the delivery and asks for a new card', () => {
    const s = store({
      ...readyToPay,
      step: 'RESULT',
      transaction: transaction({ status: 'DECLINED' }),
    });
    s.dispatch(retryWithAnotherCard());
    expect(state(s)).toMatchObject({
      step: 'CARD',
      transaction: null,
      card: null,
      cardToken: null,
      delivery,
    });
  });

  it('simple setters', () => {
    const s = store({
      step: 'CARD',
      error: { code: 'INTERNAL_ERROR', message: 'x' },
      cardError: 'x',
      notice: 'x',
      confirmation: { productId: 'p', reference: 'r' },
    });
    s.dispatch(deliveryChanged(delivery));
    s.dispatch(pollTimedOut(true));
    expect(state(s)).toMatchObject({ delivery, pollTimedOut: true });
    s.dispatch(noticeDismissed());
    s.dispatch(confirmationDismissed());
    s.dispatch(errorDismissed());
    expect(state(s)).toMatchObject({
      notice: null,
      confirmation: null,
      error: null,
    });
    s.dispatch(checkoutClosed());
    expect(state(s)).toMatchObject({ step: 'PRODUCT', cardError: null });
    s.dispatch(checkoutReset());
    expect(state(s)).toEqual(initialCheckoutState);
  });
});
