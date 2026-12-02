# Checkout FullStack Challenge

SPA móvil para comprar un producto pagándolo con tarjeta de crédito a través de una pasarela de pagos (sandbox):

**catálogo → producto → tarjeta y entrega → resumen → resultado → producto con el stock actualizado.**

| Parte | Estado |
|---|---|
| Backend (API) | ✅ Completo: productos, checkout, transacciones, clientes y entregas |
| Frontend (SPA) | 🚧 En construcción |
| Despliegue en AWS | ✅ En línea (CloudFront + EC2 + RDS en `us-east-2`) |

**En línea:**
- Sitio: https://d2mwssdkhe0cnx.cloudfront.net (el frontend se publicará aquí; hoy muestra una página provisional)
- API: https://d2mwssdkhe0cnx.cloudfront.net/api/v1
- Swagger: https://d2mwssdkhe0cnx.cloudfront.net/api/docs

El diseño completo (pantallas, sistema de diseño, estados, catálogo de errores y decisiones) está en [`docs/arquitectura.html`](docs/arquitectura.html): descárgalo y ábrelo en el navegador.

---

## Stack

| Capa | Tecnología |
|---|---|
| Frontend | React + Redux Toolkit (Vite, TypeScript) |
| Backend | NestJS 11 (TypeScript) · Arquitectura hexagonal (Ports & Adapters) · Railway Oriented Programming con `neverthrow` |
| Base de datos | PostgreSQL 16 + Prisma 7 |
| Tests | Jest (unitarios, e2e e integración contra PostgreSQL) |
| Cloud | AWS: CloudFront + S3 (SPA), EC2 (API), RDS (PostgreSQL) · IaC con AWS CDK |

---

## Flujo de pago

```mermaid
sequenceDiagram
  participant F as Front
  participant A as API
  participant D as PostgreSQL
  participant P as Pasarela
  F->>A: GET /checkout/config
  A->>P: tokens de aceptación (en caché 10 min)
  F->>P: tokeniza la tarjeta (llave pública)
  P-->>F: tok_…
  F->>A: POST /transactions
  A->>D: transacción + entrega en PENDING
  F->>A: POST /transactions/:id/payment (token)
  A->>D: reserva el cobro (UPDATE condicional)
  A->>P: cobro firmado (llave privada)
  A-->>F: 202 PENDING
  loop cada 2, 2, 3, 5 s…
    F->>A: GET /transactions/:id
    A->>P: estado
    A->>D: si es final: estado + stock + entrega (una sola transacción)
  end
```

**La tarjeta nunca llega a la API:** el navegador la tokeniza directamente con la pasarela y solo se envía el token. De la tarjeta se guardan únicamente la marca y los últimos 4 dígitos.

---

## Modelo de datos

```mermaid
erDiagram
  products ||--o{ transactions : "se compra en"
  customers ||--o{ transactions : "paga"
  transactions ||--|| deliveries : "genera"
  products {
    uuid id PK
    string sku UK
    string name
    int price_in_cents "CHECK > 0"
    int stock "CHECK >= 0"
  }
  customers {
    uuid id PK
    string email UK
    string full_name
    string phone_number
  }
  transactions {
    uuid id PK
    string reference UK "número visible TX-…"
    uuid product_id FK
    uuid customer_id FK
    int quantity "CHECK > 0"
    int product_amount_in_cents
    int base_fee_in_cents
    int delivery_fee_in_cents
    int total_amount_in_cents "CHECK = suma"
    enum status "PENDING APPROVED DECLINED VOIDED ERROR"
    timestamptz payment_started_at "reserva del cobro"
    string gateway_transaction_id UK
    string card_brand
    string card_last_four
  }
  deliveries {
    uuid id PK
    uuid transaction_id FK, UK
    string recipient_name
    string address_line
    string city
    string region
    enum status "PENDING ASSIGNED ON_HOLD CANCELLED"
  }
```

Montos en **centavos** (enteros): $189.900 COP = `18990000`. Los `CHECK` viven en la base de datos, así que se cumplen aunque falle el código.

---

## API

Prefijo `/api/v1`. Documentación interactiva en **Swagger: `/api/docs`**. El OpenAPI en JSON está en `/api/docs-json` y se puede importar directo en Postman.

| Recurso que pide la prueba | Método y ruta | Qué hace |
|---|---|---|
| **stock** (productos) | `GET /products` · `GET /products/:id` · `GET /products/:id/stock` | Catálogo, detalle y solo el stock disponible |
| — | `GET /checkout/config` | Tarifas, llave pública y tokens de aceptación |
| **transactions** | `POST /transactions` → 201 | Crea la transacción en PENDING (montos calculados por el servidor) |
| | `POST /transactions/:id/payment` → 202 | Envía el cobro con el token de la tarjeta |
| | `GET /transactions/:id` | Estado (polling); cierra la transacción cuando hay resultado |
| **customers** | `GET /customers/:id` | Cliente, con email y celular enmascarados |
| **deliveries** | `GET /deliveries/:id` | Estado de la entrega |
| — | `GET /health` | Estado de la API y de la base de datos |

**Errores:** todos responden `{ "error": { "code", "message", "details?", "requestId" } }`. El catálogo completo, con un ejemplo por código, está en Swagger. Un pago rechazado **no** es un error HTTP: es el estado `DECLINED` de la transacción.

---

## Decisiones

| Tema | Decisión |
|---|---|
| Stock | Se descuenta **solo cuando el pago queda APPROVED**, con un `UPDATE … WHERE stock >= qty` dentro de la misma transacción que cierra el pago. Se valida antes de crear la transacción y otra vez antes de cobrar. |
| Pagado pero agotado | Si dos clientes pagan las últimas unidades a la vez, el segundo queda APPROVED con la entrega en **ON_HOLD** (requiere reembolso) y el stock nunca queda negativo. |
| Doble cobro | Imposible: antes de cobrar se reserva el pago con un `UPDATE` condicional; solo una petición lo gana. |
| Pasarela que no responde | Se busca el cobro por referencia: si existe, se registra; si no, la transacción cierra en ERROR (sin cargo); si tampoco se puede consultar, queda PENDING y el polling lo resuelve. |
| Polling, no webhook | La URL de eventos se configura en un dashboard compartido que pide VPN; el polling con espera progresiva cubre el caso. |
| Tarifas | Base $3.000 y envío $10.000 COP, fijas por compra y configurables por variables de entorno. |
| Catálogo | Se siembran 5 productos, así que hay una pantalla de catálogo antes del producto. El flujo de 5 pasos del PDF empieza y termina en la página de producto. |
| Clientes | Se reutilizan por email **sin sobrescribir** sus datos: desde un checkout anónimo nadie puede cambiar los de otra persona. |

---

## Logs y trazabilidad

- **Logs estructurados (pino):** JSON de una línea en producción, consultables por campo en CloudWatch Logs Insights; formato legible en desarrollo.
- **Un `requestId` por petición:** se toma del `X-Request-Id` del cliente o del `X-Amz-Cf-Id` de CloudFront (o se genera), se devuelve en la cabecera `X-Request-Id` y en los errores, y aparece en **todos** los logs de esa petición.
- **Log de acceso:** método, ruta, código y duración de cada petición; nunca cabeceras ni cuerpo.
- **Eventos del pago** (con la referencia `TX-…`): `transaction.created`, `transaction.payment_started`, `gateway.response` (operación, código y latencia), `gateway.charge`, `transaction.payment_registered`, `transaction.finalized` y `transaction.paid_without_stock`.
- **Sin datos sensibles:** los tokens de tarjeta y de aceptación, las llaves, las firmas, la cabecera `Authorization`, el email, el teléfono, el nombre y la dirección se redactan (`[REDACTED]`) aunque se intenten registrar. Hay tests que lo verifican, y una compra real contra el sandbox se revisó línea por línea.

Ejemplo de consulta en CloudWatch Logs Insights:

```
fields @timestamp, msg, status, durationMs
| filter reference = "TX-G3NRF7HR" or requestId = "3b1f6a52-…"
| sort @timestamp asc
```

## Seguridad

- `helmet` (HSTS, CSP, `nosniff`, `X-Frame-Options`, sin `X-Powered-By`).
- Rate limiting: 120 solicitudes por minuto por IP; **10 por minuto** para crear y pagar transacciones. `TRUST_PROXY_HOPS` hace que detrás de CloudFront cuente la IP real del cliente.
- Validación estricta: se rechaza cualquier campo no declarado, incluidos precios o números de tarjeta enviados por error.
- Datos personales enmascarados en las respuestas; los errores 500 no exponen detalles internos (solo van al log).
- Las llaves de la pasarela solo existen en variables de entorno del backend; la firma de integridad se calcula en el servidor.

---

## Desarrollo local

Requisitos: Node 24 LTS (`.nvmrc`) y Docker.

```bash
docker compose up -d                 # PostgreSQL en localhost:5432
cd backend
cp .env.example .env                 # completar la URL y las llaves del sandbox de la pasarela
npm install                          # también genera el cliente de Prisma
npm run db:migrate && npm run db:seed
npm run start:dev                    # http://localhost:3000/api/docs
```

## Tests

```bash
npm run test:cov    # unitarios con cobertura (falla si baja del 80 %)
npm run test:e2e    # la app completa con la base y la pasarela en memoria
npm run test:int    # integración contra PostgreSQL real (base checkout_test)
```

| Backend | Resultado |
|---|---|
| Unitarios | 214 tests · **98,7 % statements · 88,2 % branches · 99 % functions · 99,1 % lines** |
| e2e | 10 tests: compra completa, 409, 400 con todos los campos, rate limiting |
| Integración (PostgreSQL) | 10 tests: reserva del cobro y cierre idempotente bajo concurrencia, stock nunca negativo, `CHECK` |

Frontend: pendiente.

---

## Estructura

```
backend/
  prisma/              schema, migraciones y seed (5 productos)
  src/domain/          modelos, reglas y puertos (TypeScript puro)
  src/application/     casos de uso con ROP
  src/infrastructure/  adaptadores: http, database (Prisma), payment-gateway
  test/                e2e e integración
frontend/              SPA React (en construcción)
infra/                 AWS CDK (en construcción)
docs/                  arquitectura
```
