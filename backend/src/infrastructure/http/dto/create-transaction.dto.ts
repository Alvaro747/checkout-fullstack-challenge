import { ApiProperty } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  IsInt,
  IsObject,
  IsUUID,
  Max,
  Min,
  ValidateNested,
} from 'class-validator';
import { CustomerDto } from './customer.dto';
import { DeliveryDto } from './delivery.dto';

const MAX_QUANTITY = 10;

/** Cuerpo de POST /transactions. No lleva precios ni montos: los calcula el servidor. */
export class CreateTransactionDto {
  @ApiProperty({
    format: 'uuid',
    example: '3f1c2a9e-8d4b-4c1e-9a7f-2b6d5e4c3a21',
  })
  @IsUUID('4', { message: 'productId debe ser un UUID v4' })
  productId!: string;

  @ApiProperty({
    type: 'integer',
    minimum: 1,
    maximum: MAX_QUANTITY,
    example: 1,
  })
  @IsInt({ message: 'quantity debe ser un número entero' })
  @Min(1, { message: 'quantity debe ser mayor o igual a 1' })
  @Max(MAX_QUANTITY, {
    message: `quantity debe ser menor o igual a ${MAX_QUANTITY}`,
  })
  quantity!: number;

  @ApiProperty({ type: CustomerDto })
  @IsObject({ message: 'customer es obligatorio' })
  @ValidateNested()
  @Type(() => CustomerDto)
  customer!: CustomerDto;

  @ApiProperty({ type: DeliveryDto })
  @IsObject({ message: 'delivery es obligatorio' })
  @ValidateNested()
  @Type(() => DeliveryDto)
  delivery!: DeliveryDto;
}
