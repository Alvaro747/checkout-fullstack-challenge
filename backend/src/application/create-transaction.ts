import { err, ok, ResultAsync } from 'neverthrow';
import { DomainError, productNotFound } from '../domain/errors';
import { calculateAmounts, CURRENCY, Fees } from '../domain/money';
import { ensureStock } from '../domain/product';
import { Transaction } from '../domain/transaction';
import type { ReferenceGenerator } from '../domain/reference-generator';
import type {
  CustomerRepository,
  NewCustomer,
  ProductRepository,
  TransactionRepository,
} from '../domain/repositories';

export interface CreateTransactionInput {
  productId: string;
  quantity: number;
  customer: NewCustomer;
  delivery: {
    addressLine: string;
    city: string;
    region: string;
    postalCode: string | null;
  };
}

/**
 * Paso 5.1 del PDF: crea la transacción en PENDING (con su entrega) y devuelve el número de transacción.
 * El monto lo calcula el servidor; el cliente nunca envía precios.
 */
export class CreateTransaction {
  constructor(
    private readonly products: ProductRepository,
    private readonly customers: CustomerRepository,
    private readonly transactions: TransactionRepository,
    private readonly references: ReferenceGenerator,
    private readonly fees: Fees,
  ) {}

  execute(
    input: CreateTransactionInput,
  ): ResultAsync<Transaction, DomainError> {
    return this.products
      .findById(input.productId) // Ok(Product | null) | PERSISTENCE_ERROR
      .andThen((product) =>
        product ? ok(product) : err(productNotFound(input.productId)),
      ) // Ok(Product) | PRODUCT_NOT_FOUND
      .andThen((product) => ensureStock(product, input.quantity)) // | OUT_OF_STOCK
      .andThen((product) =>
        this.customers
          .findOrCreate(input.customer) // | PERSISTENCE_ERROR
          .map((customer) => ({ product, customer })),
      )
      .andThen(({ product, customer }) =>
        this.transactions.createPending({
          reference: this.references.next(),
          productId: product.id,
          customerId: customer.id,
          quantity: input.quantity,
          currency: CURRENCY,
          ...calculateAmounts(product, input.quantity, this.fees),
          delivery: {
            recipientName: input.customer.fullName,
            phoneNumber: input.customer.phoneNumber,
            ...input.delivery,
          },
        }),
      ); // Ok(Transaction PENDING) | PERSISTENCE_ERROR
  }
}
