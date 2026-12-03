import type { Provider } from '@nestjs/common';
import { CreateTransaction } from '../../application/create-transaction';
import { GetCheckoutConfig } from '../../application/get-checkout-config';
import { GetTransaction } from '../../application/get-transaction';
import { PayTransaction } from '../../application/pay-transaction';
import {
  GetCustomer,
  GetDelivery,
  GetProduct,
  GetProducts,
} from '../../application/queries';
import { ReconcilePendingPayments } from '../../application/reconcile-pending-payments';
import { SyncPaymentStatus } from '../../application/sync-payment-status';
import { PAYMENT_GATEWAY } from '../../domain/payment-gateway';
import { REFERENCE_GENERATOR } from '../../domain/reference-generator';
import {
  CUSTOMER_REPOSITORY,
  DELIVERY_REPOSITORY,
  PRODUCT_REPOSITORY,
  TRANSACTION_REPOSITORY,
} from '../../domain/repositories';
import { FEES } from './adapters.providers';
import { useCaseProvider } from './use-case.provider';

/** Los casos de uso, cada uno con los puertos que necesita (inversión de dependencias). */
export const useCaseProviders: Provider[] = [
  useCaseProvider(GetProducts, [PRODUCT_REPOSITORY]),
  useCaseProvider(GetProduct, [PRODUCT_REPOSITORY]),
  useCaseProvider(GetCustomer, [CUSTOMER_REPOSITORY]),
  useCaseProvider(GetDelivery, [DELIVERY_REPOSITORY]),
  useCaseProvider(GetCheckoutConfig, [PAYMENT_GATEWAY, FEES]),
  useCaseProvider(CreateTransaction, [
    PRODUCT_REPOSITORY,
    CUSTOMER_REPOSITORY,
    TRANSACTION_REPOSITORY,
    REFERENCE_GENERATOR,
    FEES,
  ]),
  useCaseProvider(PayTransaction, [
    TRANSACTION_REPOSITORY,
    PRODUCT_REPOSITORY,
    CUSTOMER_REPOSITORY,
    PAYMENT_GATEWAY,
  ]),
  useCaseProvider(GetTransaction, [TRANSACTION_REPOSITORY]),
  useCaseProvider(SyncPaymentStatus, [TRANSACTION_REPOSITORY, PAYMENT_GATEWAY]),
  useCaseProvider(ReconcilePendingPayments, [
    TRANSACTION_REPOSITORY,
    SyncPaymentStatus,
  ]),
];
