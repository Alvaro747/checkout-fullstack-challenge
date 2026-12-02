import { ApiProperty } from '@nestjs/swagger';
import type { CheckoutConfig } from '../../../application/get-checkout-config';
import { CURRENCY, Customer, Product } from '../../../domain/models';
import { maskEmail, maskPhone } from '../mask';

export class CustomerResponse {
  @ApiProperty({ format: 'uuid' })
  id!: string;

  @ApiProperty({ example: 'a**@correo.co', description: 'Enmascarado.' })
  email!: string;

  @ApiProperty({ example: 'Ana Gómez' })
  fullName!: string;

  @ApiProperty({ example: '******4567', description: 'Enmascarado.' })
  phoneNumber!: string;

  static from(customer: Customer): CustomerResponse {
    return Object.assign(new CustomerResponse(), {
      id: customer.id,
      email: maskEmail(customer.email),
      fullName: customer.fullName,
      phoneNumber: maskPhone(customer.phoneNumber),
    });
  }
}

export class StockResponse {
  @ApiProperty({ format: 'uuid' })
  productId!: string;

  @ApiProperty({ type: 'integer', minimum: 0, example: 12 })
  stock!: number;

  @ApiProperty({ example: true, description: 'false cuando stock es 0.' })
  available!: boolean;

  static from(product: Product): StockResponse {
    return Object.assign(new StockResponse(), {
      productId: product.id,
      stock: product.stock,
      available: product.stock > 0,
    });
  }
}

class FeesResponse {
  @ApiProperty({ type: 'integer', example: 300_000 })
  baseFeeInCents!: number;

  @ApiProperty({ type: 'integer', example: 1_000_000 })
  deliveryFeeInCents!: number;
}

class AcceptanceResponse {
  @ApiProperty({
    description:
      'Enviar en POST /transactions/:id/payment si el cliente aceptó el reglamento.',
  })
  acceptanceToken!: string;

  @ApiProperty({
    format: 'uri',
    description: 'Link al reglamento para mostrar en el checkout.',
  })
  acceptancePermalink!: string;

  @ApiProperty({
    description:
      'Enviar si el cliente autorizó el tratamiento de datos personales.',
  })
  personalAuthToken!: string;

  @ApiProperty({ format: 'uri' })
  personalAuthPermalink!: string;
}

export class CheckoutConfigResponse {
  @ApiProperty({ enum: [CURRENCY], example: CURRENCY })
  currency!: string;

  @ApiProperty({ type: FeesResponse })
  fees!: FeesResponse;

  @ApiProperty({
    example: 'pub_test_123',
    description:
      'Llave pública para tokenizar la tarjeta desde el navegador. Es pública por diseño.',
  })
  publicKey!: string;

  @ApiProperty({
    example: 'https://sandbox.example.com/v1/tokens/cards',
    description:
      'Adónde envía el navegador la tarjeta para tokenizarla, con la llave pública. Así el número y el CVC nunca pasan por esta API.',
  })
  cardTokenizationUrl!: string;

  @ApiProperty({ type: AcceptanceResponse })
  acceptance!: AcceptanceResponse;

  static from(config: CheckoutConfig): CheckoutConfigResponse {
    return Object.assign(new CheckoutConfigResponse(), config);
  }
}
