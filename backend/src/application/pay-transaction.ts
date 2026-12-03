import { err, errAsync, ok, okAsync, ResultAsync } from 'neverthrow';
import {
  customerNotFound,
  DomainError,
  paymentInProgress,
  productNotFound,
  transactionNotFound,
} from '../domain/errors';
import { ensureStock } from '../domain/product';
import { ensurePayable, Transaction } from '../domain/transaction';
import type { PaymentGateway, PaymentResult } from '../domain/payment-gateway';
import type {
  CustomerRepository,
  ProductRepository,
  TransactionRepository,
} from '../domain/repositories';
import {
  DATA_REJECTED_MESSAGE,
  NO_CHARGE_MESSAGE,
  recordPayment,
} from './payment-outcome';

export interface PayTransactionInput {
  transactionId: string;
  cardToken: string;
  installments: number;
  acceptanceToken: string;
  personalAuthToken: string;
}

/**
 * Paso 5.2 del PDF: envía el cobro a la pasarela con el token de la tarjeta.
 * Nunca cobra dos veces: valida el estado, vuelve a validar el stock y reserva el cobro
 * con un UPDATE condicional antes de llamar a la pasarela.
 */
export class PayTransaction {
  constructor(
    private readonly transactions: TransactionRepository,
    private readonly products: ProductRepository,
    private readonly customers: CustomerRepository,
    private readonly gateway: PaymentGateway,
  ) {}

  execute(input: PayTransactionInput): ResultAsync<Transaction, DomainError> {
    return this.transactions
      .findById(input.transactionId) // Ok(Transaction | null) | PERSISTENCE_ERROR
      .andThen((tx) =>
        tx ? ok(tx) : err(transactionNotFound(input.transactionId)),
      ) // | TRANSACTION_NOT_FOUND
      .andThen(ensurePayable) // | TRANSACTION_NOT_PENDING | PAYMENT_IN_PROGRESS
      .andThen((tx) => this.ensureStillInStock(tx)) // | OUT_OF_STOCK
      .andThen((tx) =>
        this.customers
          .findById(tx.customerId)
          .andThen((customer) =>
            customer
              ? ok({ tx, email: customer.email })
              : err(customerNotFound(tx.customerId)),
          ),
      )
      .andThen(({ tx, email }) =>
        this.transactions
          .startPayment(tx.id) // reserva atómica del cobro
          .andThen((started) =>
            started ? ok({ tx, email }) : err(paymentInProgress()),
          ),
      ) // | PAYMENT_IN_PROGRESS (otra petición ganó la carrera)
      .andThen(({ tx, email }) => this.charge(tx, email, input));
  }

  private ensureStillInStock(
    tx: Transaction,
  ): ResultAsync<Transaction, DomainError> {
    return this.products
      .findById(tx.productId)
      .andThen((product) =>
        product ? ok(product) : err(productNotFound(tx.productId)),
      )
      .andThen((product) => ensureStock(product, tx.quantity))
      .map(() => tx);
  }

  private charge(
    tx: Transaction,
    customerEmail: string,
    input: PayTransactionInput,
  ): ResultAsync<Transaction, DomainError> {
    return this.gateway
      .charge({
        reference: tx.reference,
        amountInCents: tx.totalAmountInCents,
        currency: tx.currency,
        customerEmail,
        cardToken: input.cardToken,
        installments: input.installments,
        acceptanceToken: input.acceptanceToken,
        personalAuthToken: input.personalAuthToken,
      })
      .andThen((payment) => recordPayment(this.transactions, tx, payment))
      .orElse((error) => this.recover(tx, error));
  }

  /** Qué hacer cuando el cobro no devolvió una respuesta normal. */
  private recover(
    tx: Transaction,
    error: DomainError,
  ): ResultAsync<Transaction, DomainError> {
    switch (error.type) {
      case 'PAYMENT_DATA_REJECTED':
        // La pasarela no creó el cobro: se cierra en ERROR y se informa el rechazo (422).
        return this.transactions
          .finalize(tx.id, 'ERROR', DATA_REJECTED_MESSAGE)
          .andThen(() => errAsync(error));
      case 'PAYMENT_GATEWAY_UNAVAILABLE':
        // Timeout o 5xx: no se sabe si cobró. Se busca por referencia antes de decidir.
        return this.reconcileByReference(tx);
      default:
        return errAsync(error);
    }
  }

  private reconcileByReference(
    tx: Transaction,
  ): ResultAsync<Transaction, DomainError> {
    return this.gateway
      .findByReference(tx.reference)
      .map((payment): PaymentResult | null | 'unknown' => payment)
      .orElse((error) =>
        error.type === 'PAYMENT_GATEWAY_UNAVAILABLE'
          ? okAsync<'unknown', DomainError>('unknown')
          : errAsync(error),
      )
      .andThen((payment) => {
        if (payment === 'unknown') {
          // Tampoco se pudo consultar: queda PENDING y el polling lo resuelve después.
          return okAsync<Transaction, DomainError>(tx);
        }
        return payment
          ? recordPayment(this.transactions, tx, payment) // sí cobró: se registra
          : this.transactions.finalize(tx.id, 'ERROR', NO_CHARGE_MESSAGE); // no existe: no hubo cargo
      });
  }
}
