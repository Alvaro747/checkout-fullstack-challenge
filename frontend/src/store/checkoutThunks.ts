import { api } from '../services/api';
import { ApiError } from '../services/apiError';
import { tokenizeCard } from '../services/cardTokenizer';
import type { CheckoutConfig, Transaction } from '../types';
import { detectBrand, lastFour, type CardForm } from '../utils/card';
import { toTransactionBody } from '../utils/delivery';
import { createAppThunk } from './appThunk';
import { checkoutReset, transactionCreated } from './checkoutActions';
import type { CardSummary, CheckoutState } from './checkoutState';
import { refreshStock } from './productsSlice';

export const openCheckout = createAppThunk<
  CheckoutConfig,
  { productId: string; quantity: number }
>('checkout/open', () => api.getCheckoutConfig());

/** Al recargar con el modal abierto: vuelve a pedir la configuración (no se persiste). */
export const loadConfig = createAppThunk<CheckoutConfig>(
  'checkout/loadConfig',
  () => api.getCheckoutConfig(),
);

/** Tokeniza la tarjeta en la pasarela; de ella solo se queda la marca, los últimos 4 y las cuotas. */
export const submitCard = createAppThunk<
  { token: string; card: CardSummary },
  CardForm
>('checkout/submitCard', async (form, { getState }) => {
  const { config } = getState().checkout;
  if (!config) throw new ApiError('PAYMENT_GATEWAY_UNAVAILABLE');
  const result = await tokenizeCard(
    { url: config.cardTokenizationUrl, publicKey: config.publicKey },
    form,
  );
  return {
    token: result.token,
    card: {
      brand: result.brand ?? detectBrand(form.number),
      lastFour: result.lastFour || lastFour(form.number),
      installments: form.installments,
    },
  };
});

const ALREADY_SENT = new Set([
  'PAYMENT_IN_PROGRESS',
  'TRANSACTION_NOT_PENDING',
]);

/** La transacción a cobrar: la que quedó creada sin cobrar o una nueva. */
async function payableTransaction(
  checkout: CheckoutState,
  productId: string,
  onCreated: (tx: Transaction) => void,
): Promise<Transaction> {
  const current = checkout.transaction;
  if (current?.status === 'PENDING') return current;
  const created = await api.createTransaction(
    toTransactionBody(productId, checkout.quantity, checkout.delivery),
  );
  onCreated(created);
  return created;
}

/**
 * Crea la transacción (o reutiliza la que quedó creada sin cobrar) y envía el pago.
 * Si el cobro ya se había enviado (doble clic, recarga), no cobra de nuevo: trae el estado.
 * Los tokens de aceptación son de un solo uso: se piden nuevos en cada intento de pago.
 */
export const payOrder = createAppThunk<Transaction>(
  'checkout/pay',
  async (_, { getState, dispatch }) => {
    const { checkout } = getState();
    const { productId, cardToken, config, card } = checkout;
    if (!productId || !cardToken || !config || !card) {
      throw new ApiError('INTERNAL_ERROR', 'Faltan datos del pago');
    }
    if (checkout.transaction?.paymentStarted) {
      return api.getTransaction(checkout.transaction.id);
    }
    try {
      const { acceptance } = await api.getCheckoutConfig();
      const transaction = await payableTransaction(checkout, productId, (tx) =>
        dispatch(transactionCreated(tx)),
      );
      return await api
        .payTransaction(transaction.id, {
          cardToken,
          installments: card.installments,
          acceptanceToken: acceptance.acceptanceToken,
          personalAuthToken: acceptance.personalAuthToken,
        })
        .catch((error: unknown) => {
          if (error instanceof ApiError && ALREADY_SENT.has(error.code)) {
            return api.getTransaction(transaction.id);
          }
          throw error;
        });
    } catch (error) {
      if (error instanceof ApiError && error.code === 'OUT_OF_STOCK') {
        void dispatch(refreshStock(productId));
      }
      throw error;
    }
  },
);

export const pollTransaction = createAppThunk<Transaction>(
  'checkout/poll',
  async (_, { getState }) => {
    const id = getState().checkout.transaction?.id;
    if (!id) throw new ApiError('TRANSACTION_NOT_FOUND');
    return api.getTransaction(id);
  },
);

/** «Volver al producto»: limpia el checkout y recarga el stock real desde la API. */
export const finishCheckout = createAppThunk<void>(
  'checkout/finish',
  async (_, { getState, dispatch }) => {
    const { productId } = getState().checkout;
    dispatch(checkoutReset());
    if (productId) await dispatch(refreshStock(productId));
  },
);
