import { createAction } from '@reduxjs/toolkit';
import type { Transaction } from '../types';

/**
 * Acciones que disparan los thunks y atienden los reducers. Viven aparte para que
 * checkoutThunks no dependa de checkoutSlice (y no haya imports circulares).
 */
export const transactionCreated = createAction<Transaction>(
  'checkout/transactionCreated',
);

/** Limpia el checkout; si la compra se aprobó, deja el aviso de confirmación. */
export const checkoutReset = createAction('checkout/reset');
