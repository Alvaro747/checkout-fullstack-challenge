import { ApiProperty } from '@nestjs/swagger';
import {
  CURRENCY,
  Delivery,
  DELIVERY_STATUSES,
  Transaction,
  TRANSACTION_STATUSES,
} from '../../../domain/models';
import { maskPhone } from '../mask';

export class AmountsResponse {
  @ApiProperty({
    type: 'integer',
    example: 18_990_000,
    description: 'Precio × cantidad, en centavos.',
  })
  productAmountInCents!: number;

  @ApiProperty({
    type: 'integer',
    example: 300_000,
    description: 'Tarifa base fija por compra.',
  })
  baseFeeInCents!: number;

  @ApiProperty({
    type: 'integer',
    example: 1_000_000,
    description: 'Tarifa de envío fija por compra.',
  })
  deliveryFeeInCents!: number;

  @ApiProperty({
    type: 'integer',
    example: 20_290_000,
    description: 'Lo que se cobra a la tarjeta.',
  })
  totalAmountInCents!: number;

  @ApiProperty({ enum: [CURRENCY], example: CURRENCY })
  currency!: string;
}

export class CardResponse {
  @ApiProperty({ example: 'VISA' })
  brand!: string;

  @ApiProperty({ example: '4242' })
  lastFour!: string;
}

export class DeliveryResponse {
  @ApiProperty({ format: 'uuid' })
  id!: string;

  @ApiProperty({ format: 'uuid' })
  transactionId!: string;

  @ApiProperty({
    enum: DELIVERY_STATUSES,
    example: 'ASSIGNED',
    description:
      'PENDING hasta que se resuelve el pago; ASSIGNED (aprobado), ON_HOLD (aprobado pero agotado: requiere reembolso) o CANCELLED.',
  })
  status!: string;

  @ApiProperty({ nullable: true, type: String, example: null })
  statusReason!: string | null;

  @ApiProperty({ example: 'Ana Gómez' })
  recipientName!: string;

  @ApiProperty({ example: '******4567', description: 'Enmascarado.' })
  phoneNumber!: string;

  @ApiProperty({ example: 'Cl. 10 #5-20, apto 301' })
  addressLine!: string;

  @ApiProperty({ example: 'Bogotá' })
  city!: string;

  @ApiProperty({ example: 'Cundinamarca' })
  region!: string;

  @ApiProperty({ nullable: true, type: String, example: '110111' })
  postalCode!: string | null;

  static from(delivery: Delivery): DeliveryResponse {
    return Object.assign(new DeliveryResponse(), {
      id: delivery.id,
      transactionId: delivery.transactionId,
      status: delivery.status,
      statusReason: delivery.statusReason,
      recipientName: delivery.recipientName,
      phoneNumber: maskPhone(delivery.phoneNumber),
      addressLine: delivery.addressLine,
      city: delivery.city,
      region: delivery.region,
      postalCode: delivery.postalCode,
    });
  }
}

/** Lo que el front necesita para el resumen, el polling y la pantalla de resultado. */
export class TransactionResponse {
  @ApiProperty({ format: 'uuid' })
  id!: string;

  @ApiProperty({
    example: 'TX-8F2K91QZ',
    description: 'Número de transacción visible para el cliente.',
  })
  reference!: string;

  @ApiProperty({
    enum: TRANSACTION_STATUSES,
    example: 'PENDING',
    description:
      'PENDING mientras no hay resultado. APPROVED, DECLINED, VOIDED y ERROR son finales y no cambian.',
  })
  status!: string;

  @ApiProperty({
    nullable: true,
    type: String,
    example: null,
    description:
      'Motivo del resultado (p. ej. por qué se rechazó o que no hubo cargo).',
  })
  statusMessage!: string | null;

  @ApiProperty({
    description:
      'true desde que se envió el cobro: el front debe hacer polling hasta un estado final.',
    example: true,
  })
  paymentStarted!: boolean;

  @ApiProperty({ format: 'uuid' })
  productId!: string;

  @ApiProperty({ format: 'uuid' })
  customerId!: string;

  @ApiProperty({ type: 'integer', example: 1 })
  quantity!: number;

  @ApiProperty({ type: AmountsResponse })
  amounts!: AmountsResponse;

  @ApiProperty({
    type: CardResponse,
    nullable: true,
    description: 'Solo marca y últimos 4 dígitos.',
  })
  card!: CardResponse | null;

  @ApiProperty({ type: DeliveryResponse })
  delivery!: DeliveryResponse;

  @ApiProperty({ type: String, format: 'date-time' })
  createdAt!: string;

  @ApiProperty({ type: String, format: 'date-time', nullable: true })
  finalizedAt!: string | null;

  static from(tx: Transaction): TransactionResponse {
    return Object.assign(new TransactionResponse(), {
      id: tx.id,
      reference: tx.reference,
      status: tx.status,
      statusMessage: tx.statusMessage,
      paymentStarted: tx.paymentStartedAt !== null,
      productId: tx.productId,
      customerId: tx.customerId,
      quantity: tx.quantity,
      amounts: {
        productAmountInCents: tx.productAmountInCents,
        baseFeeInCents: tx.baseFeeInCents,
        deliveryFeeInCents: tx.deliveryFeeInCents,
        totalAmountInCents: tx.totalAmountInCents,
        currency: tx.currency,
      },
      card: tx.card,
      delivery: DeliveryResponse.from(tx.delivery),
      createdAt: tx.createdAt.toISOString(),
      finalizedAt: tx.finalizedAt?.toISOString() ?? null,
    });
  }
}
