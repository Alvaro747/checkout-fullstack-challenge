import { INestApplication, ValidationPipe } from '@nestjs/common';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import helmet from 'helmet';
import { ERROR_CATALOG, ERROR_CODES } from './error-catalog';
import { HttpExceptionFilter } from './http-exception.filter';
import { validationException } from './validation';

export const API_PREFIX = 'api/v1';
export const DOCS_PATH = 'api/docs';

const errorTable = ERROR_CODES.map(
  (code) =>
    `| \`${code}\` | ${ERROR_CATALOG[code].status} | ${ERROR_CATALOG[code].when} |`,
).join('\n');

/** Portada de la documentación (Markdown que Swagger UI muestra arriba de los endpoints). */
const API_DESCRIPTION = `
API del checkout de una tienda: catálogo con stock, transacciones con pago con tarjeta, clientes y entregas.

## Flujo de compra
1. \`GET /products\` y \`GET /products/{id}\`: catálogo y stock.
2. \`GET /checkout/config\`: tarifas, llave pública y tokens de aceptación.
3. El navegador tokeniza la tarjeta directamente con la pasarela (la tarjeta nunca llega a esta API).
4. \`POST /transactions\`: crea la transacción en \`PENDING\` con sus montos calculados por el servidor.
5. \`POST /transactions/{id}/payment\`: envía el cobro con el token (responde \`202\`).
6. \`GET /transactions/{id}\` cada pocos segundos hasta un estado final. Al aprobarse se descuenta el stock y se asigna la entrega.

## Convenciones
- **Montos en centavos** (enteros): \`$189.900 COP\` se envía y se recibe como \`18990000\`.
- **Ids** en formato UUID v4.
- **Rate limiting:** 120 solicitudes por minuto por IP. Cada respuesta trae las cabeceras \`X-RateLimit-*\`; al superarlo se responde \`429\` con \`Retry-After\`.
- **Datos de tarjeta:** nunca llegan a esta API. El navegador tokeniza la tarjeta directamente con la pasarela de pagos y aquí solo se recibe el token.

## Errores
Todos los errores tienen la misma forma. El cliente decide qué mostrar según \`code\`, que es estable; \`message\` sirve de respaldo. \`requestId\` identifica la petición en los logs (también llega en la cabecera \`X-Request-Id\`).

\`\`\`json
{ "error": { "code": "PRODUCT_NOT_FOUND", "message": "El producto no existe o ya no está disponible.", "requestId": "3b1f6a52-…" } }
\`\`\`

| code | HTTP | Cuándo |
|---|---|---|
${errorTable}

Un pago rechazado **no** es un error HTTP: es un estado de la transacción (\`DECLINED\`).
`;

/**
 * Configuración HTTP compartida por main.ts y los tests e2e,
 * para que los tests prueben exactamente la misma app que se despliega.
 */
export function configureApp(
  app: INestApplication,
  { trustProxyHops = 0 }: { trustProxyHops?: number } = {},
): void {
  if (trustProxyHops > 0) {
    // Detrás de CloudFront: req.ip (y el rate limiting) usan la IP real del cliente, no la del proxy.
    (app as NestExpressApplication).set('trust proxy', trustProxyHops);
  }
  app.setGlobalPrefix(API_PREFIX);
  app.use(helmet());
  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      forbidNonWhitelisted: true,
      transform: true,
      exceptionFactory: validationException,
    }),
  );
  app.useGlobalFilters(new HttpExceptionFilter());

  const document = SwaggerModule.createDocument(
    app,
    new DocumentBuilder()
      .setTitle('Checkout API')
      .setDescription(API_DESCRIPTION)
      .setVersion('1.0')
      .addServer('/', 'Este servidor')
      .addTag('Productos', 'Catálogo de la tienda y stock disponible.')
      .addTag('Checkout', 'Configuración que el front necesita antes de pagar.')
      .addTag(
        'Ubicaciones',
        'Departamentos y municipios de Colombia válidos para la entrega.',
      )
      .addTag(
        'Transacciones',
        'Crear, pagar y consultar el estado. Escrituras con límite de 10 solicitudes por minuto.',
      )
      .addTag(
        'Clientes',
        'Datos de clientes, con email y celular enmascarados.',
      )
      .addTag('Entregas', 'Estado de la entrega asociada a cada transacción.')
      .addTag('Salud', 'Estado de la API para el despliegue y el monitoreo.')
      .build(),
    {
      // operationId legibles (Products_list) para Postman y generadores de clientes.
      operationIdFactory: (controllerKey, methodKey) =>
        `${controllerKey.replace(/Controller$/, '')}_${methodKey}`,
    },
  );
  SwaggerModule.setup(DOCS_PATH, app, document, {
    jsonDocumentUrl: `${DOCS_PATH}-json`,
    customSiteTitle: 'Checkout API · Documentación',
    swaggerOptions: {
      docExpansion: 'list',
      deepLinking: true,
      defaultModelsExpandDepth: 0,
      displayRequestDuration: true,
      tryItOutEnabled: true,
      filter: true,
    },
  });
}
