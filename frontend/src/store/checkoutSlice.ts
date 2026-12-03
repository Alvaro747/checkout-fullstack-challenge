import { createSlice, type PayloadAction } from '@reduxjs/toolkit';
import type { AppError } from '../types';
import type { DeliveryForm } from '../utils/delivery';
import { checkoutReset, transactionCreated } from './checkoutActions';
import { initialCheckoutState, type CheckoutState } from './checkoutState';
import {
  loadConfig,
  openCheckout,
  payOrder,
  pollTransaction,
  submitCard,
} from './checkoutThunks';

/** Cómo se recupera la interfaz de cada error al pagar. */
function applyPaymentError(state: CheckoutState, error: AppError): void {
  switch (error.code) {
    case 'OUT_OF_STOCK': {
      // Vuelve al producto con la cantidad ajustada a lo que queda.
      const available = Number(error.details?.available ?? 0);
      state.quantity = Math.max(1, Math.min(state.quantity, available));
      state.transaction = null;
      state.step = 'PRODUCT';
      state.error = error;
      return;
    }
    case 'PAYMENT_DATA_REJECTED':
      // La transacción quedó en ERROR: se pide otra tarjeta y se creará una nueva.
      state.transaction = null;
      state.card = null;
      state.cardToken = null;
      state.step = 'CARD';
      state.cardError = 'error.PAYMENT_DATA_REJECTED';
      return;
    case 'TRANSACTION_NOT_FOUND':
      state.transaction = null;
      state.error = error;
      return;
    default:
      state.error = error;
  }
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
        state.notice = 'checkout.reenterCard';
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
  },
  extraReducers: (builder) => {
    builder
      .addCase(transactionCreated, (state, { payload }) => {
        state.transaction = payload;
      })
      .addCase(checkoutReset, (state) => {
        const { transaction } = state;
        Object.assign(state, initialCheckoutState);
        if (transaction?.status === 'APPROVED') {
          state.confirmation = {
            productId: transaction.productId,
            reference: transaction.reference,
          };
        }
      })
      .addCase(openCheckout.pending, (state, { meta }) => {
        const { productId, quantity } = meta.arg;
        if (state.productId !== productId || state.quantity !== quantity) {
          state.transaction = null;
        }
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
        if (payload?.code === 'CARD_TOKENIZATION_FAILED') {
          state.cardError = 'error.CARD_TOKENIZATION_FAILED';
        } else {
          state.error = payload ?? null;
        }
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
        if (payload) applyPaymentError(state, payload);
      })
      .addCase(pollTransaction.fulfilled, (state, { payload }) => {
        state.transaction = payload;
      })
      .addCase(pollTransaction.rejected, (state, { payload }) => {
        // Un transactionId viejo (p. ej. de otra base): se limpia sin mostrar error.
        if (payload?.code === 'TRANSACTION_NOT_FOUND') {
          Object.assign(state, initialCheckoutState);
        }
      });
  },
});

export const {
  quantityChanged,
  deliveryChanged,
  deliverySubmitted,
  stepChanged,
  checkoutClosed,
  retryWithAnotherCard,
  pollTimedOut,
  errorDismissed,
  noticeDismissed,
  confirmationDismissed,
} = checkoutSlice.actions;

export default checkoutSlice.reducer;
