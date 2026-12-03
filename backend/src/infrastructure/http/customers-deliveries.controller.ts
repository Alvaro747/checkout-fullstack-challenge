import { Controller, Get, Param } from '@nestjs/common';
import {
  ApiOkResponse,
  ApiOperation,
  ApiParam,
  ApiTags,
} from '@nestjs/swagger';
import { GetCustomer, GetDelivery } from '../../application/queries';
import { ApiErrors } from './api-docs';
import { CustomerResponse } from './dto/customer.response';
import { DeliveryResponse } from './dto/delivery.response';
import { unwrapOrThrow } from './errors';
import { UuidParam } from './validation';

@ApiTags('Clientes')
@Controller('customers')
export class CustomersController {
  constructor(private readonly getCustomer: GetCustomer) {}

  @Get(':id')
  @ApiOperation({
    summary: 'Datos de un cliente',
    description:
      'La API no tiene autenticación, así que el email y el celular salen enmascarados.',
  })
  @ApiParam({ name: 'id', format: 'uuid' })
  @ApiOkResponse({ type: CustomerResponse })
  @ApiErrors(['VALIDATION_ERROR', 'CUSTOMER_NOT_FOUND'])
  async detail(
    @Param('id', UuidParam('id')) id: string,
  ): Promise<CustomerResponse> {
    return CustomerResponse.from(
      unwrapOrThrow(await this.getCustomer.execute(id)),
    );
  }
}

@ApiTags('Entregas')
@Controller('deliveries')
export class DeliveriesController {
  constructor(private readonly getDelivery: GetDelivery) {}

  @Get(':id')
  @ApiOperation({
    summary: 'Estado de una entrega',
    description:
      'PENDING hasta que se resuelve el pago; luego ASSIGNED, ON_HOLD (pagada pero agotada: requiere reembolso) o CANCELLED.',
  })
  @ApiParam({ name: 'id', format: 'uuid' })
  @ApiOkResponse({ type: DeliveryResponse })
  @ApiErrors(['VALIDATION_ERROR', 'DELIVERY_NOT_FOUND'])
  async detail(
    @Param('id', UuidParam('id')) id: string,
  ): Promise<DeliveryResponse> {
    return DeliveryResponse.from(
      unwrapOrThrow(await this.getDelivery.execute(id)),
    );
  }
}
