# Checkout FullStack Challenge

SPA móvil para comprar un producto pagándolo con tarjeta de crédito a través de una pasarela de pagos (sandbox):

**catálogo → producto → tarjeta y entrega → resumen → resultado → producto con el stock actualizado.**

| Parte | Estado |
|---|---|
| Backend (API) | ✅ Completo: productos, checkout, transacciones, clientes y entregas |
| Frontend (SPA) | ✅ Completo: catálogo, producto, tarjeta y entrega, resumen (Backdrop), resultado |
| Despliegue en AWS | ✅ En línea (CloudFront + EC2 + RDS en `us-east-2`) |

**En línea** (sandbox: usa `4242 4242 4242 4242` para un pago aprobado y `4111 1111 1111 1111` para uno rechazado, con cualquier fecha futura y CVC):
- Tienda: https://d2mwssdkhe0cnx.cloudfront.net (ábrela en el celular o en modo móvil del navegador)
- API: https://d2mwssdkhe0cnx.cloudfront.net/api/v1
- Swagger: https://d2mwssdkhe0cnx.cloudfront.net/api/docs

El diseño completo (pantallas, sistema de diseño, estados, catálogo de errores y decisiones) está en [`docs/arquitectura.html`](docs/arquitectura.html): descárgalo y ábrelo en el navegador.

---

## Stack

| Capa | Tecnología |
|---|---|
| Frontend | React 19 + Redux Toolkit + React Router 7 (Vite, TypeScript) · CSS propio con Grid y Flexbox |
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
  A->>P: tokens de aceptación (de un solo uso)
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
| — | `GET /locations` | Departamentos y municipios de Colombia (DIVIPOLA del DANE) |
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

## Frontend

- **Flux con Redux Toolkit:** los componentes solo hacen `dispatch`; los thunks hablan con `services/` y los slices deciden el estado. Ningún componente llama a `fetch`.
- **El checkout es una máquina de pasos** (`PRODUCT → CARD → DELIVERY → SUMMARY → RESULT`) que se abre sobre la página del producto: un modal (bottom sheet en móvil) con tarjeta y entrega, el resumen como **Backdrop de Material** y la pantalla de resultado con polling.
- **La tarjeta nunca toca nuestra API:** el navegador la tokeniza directo con la pasarela (llave pública). El número y el CVC viven solo en el estado local del formulario; el token, solo en memoria.
- **Resiliente a recargas:** en `localStorage` se guarda solo el progreso no sensible (paso, producto, cantidad, entrega, marca y últimos 4, transacción). Si se recarga durante el pago, retoma el polling; si se recarga antes, vuelve a pedir la tarjeta con la entrega ya llena.
- **Sin cobros dobles:** el botón se bloquea mientras se envía, y si el cobro ya salió (doble clic, otra pestaña, recarga) solo consulta el estado.
- **Cada error del catálogo tiene su respuesta en la UI:** stock agotado ajusta la cantidad, tarjeta rechazada vuelve al paso de la tarjeta, pasarela caída ofrece «Reintentar», 429 indica cuánto esperar. Los resultados siempre dicen si hubo cobro.
- **Validación en vivo:** Luhn, VISA/MasterCard por BIN (con logo), vencimiento, CVC y los mismos formatos que valida el backend; los errores aparecen al salir del campo.
- **Departamento y ciudad sin texto libre:** se eligen con buscadores accesibles (combobox ARIA) sobre la DIVIPOLA del DANE: 33 departamentos y 1.122 municipios. La búsqueda ignora tildes y mayúsculas y la ciudad se filtra por departamento. El backend rechaza cualquier par que no exista, así no entran datos mal escritos aunque se llame a la API directamente.
- **Mobile first** (probado en 375 × 667 sin scroll horizontal), escritorio con catálogo de 3 columnas y modal centrado, botones de 44 px, foco atrapado en los diálogos, `aria-live` en el estado del pago y `prefers-reduced-motion`.
- **Ilustraciones WebP propias** (menos de 10 KB cada una), generadas con `npm run images`.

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

cd ../frontend                       # en otra terminal
npm install
npm run dev                          # http://localhost:5173 (las llamadas a /api van al backend)
```

## Despliegue en AWS

Una sola stack de CDK (`infra/`) en `us-east-2`:
- **CloudFront** sirve la SPA desde un bucket S3 privado (OAC) y envía `/api/*` a la API.
- **La API** corre en Docker en una **EC2 t4g.micro**.
- **La base** es un **RDS PostgreSQL db.t4g.micro** en una subred aislada.
- **Las llaves** viven en Secrets Manager.
- **Los logs** van a CloudWatch y se guardan 7 días.
- **No hay NAT Gateway.** Cuesta unos US$25 al mes.

```bash
cd frontend && npm run build                    # la SPA que se publica en S3
cd ../infra
PAYMENT_GATEWAY_ORIGIN=https://<host-de-la-pasarela> npx cdk deploy
# Una sola vez: cargar la URL y las llaves de la pasarela en el secreto checkout/payment-gateway
```

Al arrancar, la EC2 lee los secretos, aplica las migraciones por SSL contra RDS y levanta la API. Los archivos con hash de la SPA se cachean un año y el `index.html` se revalida en cada visita. `npx cdk destroy` borra todo.

## Tests

Todo con Jest. Ambos proyectos fallan si la cobertura baja del 80 %.

```bash
cd backend
npm run test:cov    # unitarios con cobertura
npm run test:e2e    # la app completa con la base y la pasarela en memoria
npm run test:int    # integración contra PostgreSQL real (base checkout_test)

cd frontend
npm run test:cov    # componentes, store y servicios con Testing Library (jsdom)
```

| Proyecto | Tests | Statements | Branches | Functions | Lines |
|---|---|---|---|---|---|
| **Backend** (unitarios) | 238 | **98,84 %** | **89,31 %** | **99,09 %** | **99,2 %** |
| **Frontend** | 208 | **99,88 %** | **97,28 %** | **100 %** | **99,87 %** |

Además, en el backend:
- **e2e:** 13 tests (compra completa, 409, 400 con todos los campos, ciudad fuera de su departamento, `GET /locations`, rate limiting y `requestId`).
- **Integración contra PostgreSQL:** 10 tests (reserva del cobro y cierre idempotente bajo concurrencia, stock nunca negativo, `CHECK`).

La infraestructura tiene 11 tests sobre la plantilla de CDK. El flujo completo también se probó en un navegador real (375 × 667) contra el sandbox: compra aprobada, rechazada, «Intentar con otra tarjeta» y recargas a mitad del pago.

---

## Estructura

```
backend/
  prisma/              schema, migraciones y seed (5 productos)
  src/domain/          modelos, reglas y puertos (TypeScript puro)
  src/application/     casos de uso con ROP
  src/infrastructure/  adaptadores: http, database (Prisma), payment-gateway
  test/                e2e e integración
frontend/
  src/store/           Redux: productos, checkout y persistencia en localStorage
  src/pages/           catálogo y producto (una por ruta)
  src/components/      modal de tarjeta y entrega, resumen (Backdrop), resultado y ui/
  src/services/        API propia y tokenización en la pasarela
  src/utils/           reglas puras: tarjeta, entrega, dinero, polling
infra/                 AWS CDK: red, RDS, EC2, CloudFront + S3, secretos y logs
docs/                  arquitectura
```
