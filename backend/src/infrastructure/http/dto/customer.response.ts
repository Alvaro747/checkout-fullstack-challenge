import { ApiProperty } from '@nestjs/swagger';
import type { Customer } from '../../../domain/customer';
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
