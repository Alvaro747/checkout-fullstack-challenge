import {
  createAsyncThunk,
  createSlice,
  type PayloadAction,
} from '@reduxjs/toolkit';
import { api, ApiError, toAppError } from '../services/api';
import { tokenizeCard } from '../services/cardTokenizer';
import {
  detectBrand,
  lastFour,
  type CardBrand,
  type CardForm,
} from '../utils/card';
import {
  EMPTY_DELIVERY,
  toTransactionBody,
  type DeliveryForm,
} from '../utils/delivery';
import type { AppError, CheckoutConfig, Transaction } from '../types';
import { refreshStock } from './productsSlice';

/** PRODUCT → CARD → DELIVERY → SUMMARY → RESULT → PRODUCT */
export type CheckoutStep =
  'PRODUCT' | 'CARD' | 'DELIVERY' | 'SUMMARY' | 'RESULT';

export interface CardSummary {
  brand: CardBrand | null;
  lastFour: string;
  installments: number;
}

export interface CheckoutState {
  step: CheckoutStep;
  productId: string | null;
  quantity: number;
  delivery: DeliveryForm;
  card: CardSummary | null;
  /** Solo en memoria: nunca se persiste (ver store/persistence.ts). */
  cardToken: string | null;
  /** Solo en memoria: los tokens de aceptación se piden de nuevo en cada sesión. */
  config: CheckoutConfig | null;
  transaction: Transaction | null;
  busy: boolean;
  error: AppError | null;
  cardError: string | null;
  notice: string | null;
  pollTimedOut: boolean;
  /** Compra aprobada recién cerrada: la página de producto muestra el aviso con el stock nuevo. */
  confirmation: { productId: string; reference: string } | null;
}

export const initialCheckoutState: CheckoutState = {
  step: 'PRODUCT',
  productId: null,
  quantity: 1,
  delivery: EMPTY_DELIVERY,
  card: null,
  cardToken: null,
  config: null,
  transaction: null,
  busy: false,
  error: null,
  cardError: null,
  notice: null,
  pollTimedOut: false,
  confirmation: null,
};

type ThunkApi = { state: { checkout: CheckoutState }; rejectValue: AppError };

export const openCheckout = createAsyncThunk<
  CheckoutConfig,
  { productId: string; quantity: number },
  ThunkApi
>('checkout/open', async (_, { rejectWithValue }) => {
  try {
    return await api.getCheckoutConfig();
  } catch (error) {
    return rejectWithValue(toAppError(error));
  }
});

/** Al recargar con el modal abierto: vuelve a pedir la configuración (no se persiste). */
export const loadConfig = createAsyncThunk<CheckoutConfig, void, ThunkApi>(
  'checkout/loadConfig',
  async (_, { rejectWithValue }) => {
    try {
      return await api.getCheckoutConfig();
    } catch (error) {
      return rejectWithValue(toAppError(error));
    }
  },
);

export const submitCard = createAsyncThunk<
  { token: string; card: CardSummary },
  CardForm,
  ThunkApi
>('checkout/submitCard', async (form, { getState, rejectWithValue }) => {
  const { config } = getState().checkout;
  try {
    if (!config)
      throw new ApiError('PAYMENT_GATEWAY_UNAVAILABLE', 'Sin configuración');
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
  } catch (error) {
    return rejectWithValue(toAppError(error));
  }
});

/**
 * Crea la transacción (o reutiliza la que quedó creada sin cobrar) y envía el pago.
 * Si el cobro ya se había enviado (doble clic, recarga), no cobra de nuevo: trae el estado.
 * Los tokens de aceptación son de un solo uso: se piden nuevos en cada intento de pago.
 */
export const payOrder = createAsyncThunk<Transaction, void, ThunkApi>(
  'checkout/pay',
  async (_, { getState, dispatch, rejectWithValue }) => {
    const { checkout } = getState();
    const { productId, quantity, delivery, cardToken, config, card } = checkout;
    try {
      if (!productId || !cardToken || !config || !card) {
        throw new ApiError('INTERNAL_ERROR', 'Faltan datos del pago');
      }
      let transaction = checkout.transaction;
      if (transaction?.paymentStarted)
        return await api.getTransaction(transaction.id);
      const { acceptance } = await api.getCheckoutConfig();
      if (!transaction || transaction.status !== 'PENDING') {
        transaction = await api.createTransaction(
          toTransactionBody(productId, quantity, delivery),
        );
        dispatch(transactionCreated(transaction));
      }
      try {
        return await api.payTransaction(transaction.id, {
          cardToken,
          installments: card.installments,
          acceptanceToken: acceptance.acceptanceToken,
          personalAuthToken: acceptance.personalAuthToken,
        });
      } catch (error) {
        const alreadySent =
          error instanceof ApiError &&
          (error.code === 'PAYMENT_IN_PROGRESS' ||
            error.code === 'TRANSACTION_NOT_PENDING');
        if (alreadySent) return await api.getTransaction(transaction.id);
        throw error;
      }
    } catch (error) {
      const appError = toAppError(error);
      if (appError.code === 'OUT_OF_STOCK' && productId)
        void dispatch(refreshStock(productId));
      return rejectWithValue(appError);
    }
  },
);

export const pollTransaction = createAsyncThunk<Transaction, void, ThunkApi>(
  'checkout/poll',
  async (_, { getState, rejectWithValue }) => {
    const id = getState().checkout.transaction?.id;
    try {
      if (!id) throw new ApiError('TRANSACTION_NOT_FOUND', 'Sin transacción');
      return await api.getTransaction(id);
    } catch (error) {
      return rejectWithValue(toAppError(error));
    }
  },
);

/** «Volver al producto»: limpia el checkout y recarga el stock real desde la API. */
export const finishCheckout = createAsyncThunk<void, void, ThunkApi>(
  'checkout/finish',
  async (_, { getState, dispatch }) => {
    const { productId } = getState().checkout;
    dispatch(checkoutReset());
    if (productId) await dispatch(refreshStock(productId));
  },
);

function outOfStockMessage(error: AppError): string {
  const available = Number(error.details?.available ?? 0);
  if (available <= 0)
    return 'Se agotó este producto mientras comprabas. No se hizo ningún cobro.';
  return `Solo quedan ${available} ${available === 1 ? 'unidad' : 'unidades'}. Ajustamos la cantidad; no se hizo ningún cobro.`;
}

const checkoutSlice = createSlice({
  name: 'checkout',
  initialState: initialCheckoutState,
  reducers: {
    quantityChanged(
      state,
      { payload }: PayloadAction<{ productId: string; quantity: number }>,
    ) {
      if (state.productId !== payload.productId) {
        // Otro producto: lo de un checkout anterior sin cobrar ya no aplica.
        if (state.step !== 'PRODUCT') return;
        state.transaction = null;
        state.productId = payload.productId;
      }
      state.quantity = payload.quantity;
    },
    deliveryChanged(state, { payload }: PayloadAction<DeliveryForm>) {
      state.delivery = payload;
    },
    /** «Ver resumen»: sin token (p. ej. tras recargar) hay que pedir la tarjeta otra vez. */
    deliverySubmitted(state, { payload }: PayloadAction<DeliveryForm>) {
      state.delivery = payload;
      state.error = null;
      if (state.cardToken) {
        state.step = 'SUMMARY';
      } else {
        state.step = 'CARD';
        state.notice =
          'Por seguridad, vuelve a ingresar los datos de tu tarjeta.';
      }
    },
    /** Volver a un paso del modal para editar: una transacción sin cobrar ya no sirve. */
    stepChanged(state, { payload }: PayloadAction<'CARD' | 'DELIVERY'>) {
      state.step = payload;
      state.error = null;
      if (state.transaction && !state.transaction.paymentStarted)
        state.transaction = null;
    },
    checkoutClosed(state) {
      state.step = 'PRODUCT';
      state.error = null;
      state.cardError = null;
      state.notice = null;
    },
    transactionCreated(state, { payload }: PayloadAction<Transaction>) {
      state.transaction = payload;
    },
    /** Pago rechazado o con error: crea una transacción nueva y conserva la entrega. */
    retryWithAnotherCard(state) {
      state.transaction = null;
      state.card = null;
      state.cardToken = null;
      state.pollTimedOut = false;
      state.error = null;
      state.step = 'CARD';
    },
    pollTimedOut(state, { payload }: PayloadAction<boolean>) {
      state.pollTimedOut = payload;
    },
    errorDismissed(state) {
      state.error = null;
    },
    noticeDismissed(state) {
      state.notice = null;
    },
    confirmationDismissed(state) {
      state.confirmation = null;
    },
    checkoutReset(state) {
      const transaction = state.transaction;
      Object.assign(state, initialCheckoutState);
      if (transaction?.status === 'APPROVED') {
        state.confirmation = {
          productId: transaction.productId,
          reference: transaction.reference,
        };
      }
    },
  },
  extraReducers: (builder) => {
    builder
      .addCase(openCheckout.pending, (state, { meta }) => {
        const { productId, quantity } = meta.arg;
        if (state.productId !== productId || state.quantity !== quantity)
          state.transaction = null;
        state.productId = productId;
        state.quantity = quantity;
        state.busy = true;
        state.error = null;
        state.confirmation = null;
      })
      .addCase(openCheckout.fulfilled, (state, { payload }) => {
        state.busy = false;
        state.config = payload;
        state.step = 'CARD';
      })
      .addCase(openCheckout.rejected, (state, { payload }) => {
        state.busy = false;
        state.error = payload ?? null;
      })
      .addCase(loadConfig.fulfilled, (state, { payload }) => {
        state.config = payload;
      })
      .addCase(loadConfig.rejected, (state, { payload }) => {
        state.step = 'PRODUCT';
        state.error = payload ?? null;
      })
      .addCase(submitCard.pending, (state) => {
        state.busy = true;
        state.cardError = null;
        state.error = null;
      })
      .addCase(submitCard.fulfilled, (state, { payload }) => {
        state.busy = false;
        state.cardToken = payload.token;
        state.card = payload.card;
        state.notice = null;
        state.step = 'DELIVERY';
      })
      .addCase(submitCard.rejected, (state, { payload }) => {
        state.busy = false;
        if (payload?.code === 'CARD_TOKENIZATION_FAILED')
          state.cardError = payload.message;
        else state.error = payload ?? null;
      })
      .addCase(payOrder.pending, (state) => {
        state.busy = true;
        state.error = null;
      })
      .addCase(payOrder.fulfilled, (state, { payload }) => {
        state.busy = false;
        state.transaction = payload;
        state.pollTimedOut = false;
        state.step = 'RESULT';
      })
      .addCase(payOrder.rejected, (state, { payload }) => {
        state.busy = false;
        const error = payload ?? null;
        switch (error?.code) {
          case 'OUT_OF_STOCK': {
            const available = Number(error.details?.available ?? 0);
            state.quantity = Math.max(1, Math.min(state.quantity, available));
            state.transaction = null;
            state.step = 'PRODUCT';
            state.error = { ...error, message: outOfStockMessage(error) };
            break;
          }
          case 'PAYMENT_DATA_REJECTED':
            state.transaction = null;
            state.card = null;
            state.cardToken = null;
            state.step = 'CARD';
            state.cardError =
              'La pasarela rechazó los datos de la tarjeta. Revísalos o usa otra tarjeta; no se hizo ningún cobro.';
            break;
          case 'TRANSACTION_NOT_FOUND':
            state.transaction = null;
            state.error = error;
            break;
          default:
            state.error = error;
        }
      })
      .addCase(pollTransaction.fulfilled, (state, { payload }) => {
        state.transaction = payload;
      })
      .addCase(pollTransaction.rejected, (state, { payload }) => {
        // Un transactionId viejo (p. ej. de otra base): se limpia sin mostrar error.
        if (payload?.code === 'TRANSACTION_NOT_FOUND')
          Object.assign(state, initialCheckoutState);
      });
  },
});

export const {
  quantityChanged,
  deliveryChanged,
  deliverySubmitted,
  stepChanged,
  checkoutClosed,
  transactionCreated,
  retryWithAnotherCard,
  pollTimedOut,
  errorDismissed,
  noticeDismissed,
  confirmationDismissed,
  checkoutReset,
} = checkoutSlice.actions;

export default checkoutSlice.reducer;
