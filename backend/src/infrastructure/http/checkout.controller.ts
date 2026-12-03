import { Controller, Get } from '@nestjs/common';
import { ApiOkResponse, ApiOperation, ApiTags } from '@nestjs/swagger';
import { GetCheckoutConfig } from '../../application/get-checkout-config';
import { ApiErrors } from './api-docs';
import { CheckoutConfigResponse } from './dto/checkout-config.response';
import { unwrapOrThrow } from './errors';

@ApiTags('Checkout')
@Controller('checkout')
export class CheckoutController {
  constructor(private readonly getCheckoutConfig: GetCheckoutConfig) {}

  @Get('config')
  @ApiOperation({
    summary: 'Configuración para abrir el checkout',
    description:
      'Tarifas, llave pública para tokenizar la tarjeta en el navegador y los dos tokens de aceptación ' +
      '(reglamento y tratamiento de datos) con sus links, que el cliente debe aceptar antes de pagar.',
  })
  @ApiOkResponse({ type: CheckoutConfigResponse })
  @ApiErrors(['PAYMENT_GATEWAY_UNAVAILABLE'])
  async config(): Promise<CheckoutConfigResponse> {
    return CheckoutConfigResponse.from(
      unwrapOrThrow(await this.getCheckoutConfig.execute()),
    );
  }
}
