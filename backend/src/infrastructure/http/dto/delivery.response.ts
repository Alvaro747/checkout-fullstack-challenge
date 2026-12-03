import { ApiProperty } from '@nestjs/swagger';
import { Delivery, DELIVERY_STATUSES } from '../../../domain/delivery';
import { maskPhone } from '../mask';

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

  @ApiProperty({ example: 'Medellín' })
  city!: string;

  @ApiProperty({ example: 'Antioquia' })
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
