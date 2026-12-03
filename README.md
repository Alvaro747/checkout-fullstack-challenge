# Checkout FullStack Challenge

SPA móvil para comprar un producto con tarjeta de crédito a través de una pasarela de pagos (sandbox). Incluye el frontend en React + Redux, una API en NestJS con arquitectura hexagonal, PostgreSQL, y despliegue en AWS con infraestructura como código.

## 🔗 En línea

| | URL |
|---|---|
| **Tienda** (ábrela en el celular o en modo móvil del navegador) | https://d2mwssdkhe0cnx.cloudfront.net |
| **API** | https://d2mwssdkhe0cnx.cloudfront.net/api/v1 |
| **Swagger** (documentación interactiva) | https://d2mwssdkhe0cnx.cloudfront.net/api/docs |
| **OpenAPI JSON** (se importa directo en Postman) | https://d2mwssdkhe0cnx.cloudfront.net/api/docs-json |

**Tarjetas del sandbox:** `4242 4242 4242 4242` → aprobada · `4111 1111 1111 1111` → rechazada. Sirve cualquier fecha futura y cualquier CVC de 3 dígitos.

---

## Contenido

1. [El flujo en 5 pasos](#el-flujo-en-5-pasos)
2. [Stack](#stack)
3. [Arquitectura en AWS](#arquitectura-en-aws)
4. [Arquitectura del backend: hexagonal + ROP](#arquitectura-del-backend-hexagonal--rop)
5. [Flujo de pago](#flujo-de-pago)
6. [Modelo de datos](#modelo-de-datos)
7. [API](#api)
8. [Decisiones de negocio](#decisiones-de-negocio)
9. [Frontend](#frontend)
10. [Seguridad](#seguridad)
11. [Logs y trazabilidad](#logs-y-trazabilidad)
12. [Tests y cobertura](#tests-y-cobertura)
13. [Correr el proyecto localmente](#correr-el-proyecto-localmente)
14. [Despliegue](#despliegue)
15. [Estructura del repositorio](#estructura-del-repositorio)
16. [Uso de IA](#uso-de-ia)

El diseño completo (pantallas, sistema de diseño, estados, catálogo de errores y decisiones) está en [`docs/arquitectura.html`](docs/arquitectura.html): descárgalo y ábrelo en el navegador.

---

## El flujo en 5 pasos

**Producto → Tarjeta y entrega → Resumen → Estado final → Producto con el stock actualizado.** Antes hay un catálogo, porque se siembran 5 productos.

| Catálogo | 1 · Producto | 2 · Tarjeta | 2 · Entrega |
|:-:|:-:|:-:|:-:|
| <img src="docs/screenshots/1-catalogo.webp" width="180" alt="Catálogo"> | <img src="docs/screenshots/2-producto.webp" width="180" alt="Producto con stock y botón de pago"> | <img src="docs/screenshots/3-tarjeta.webp" width="180" alt="Modal de tarjeta con detección de VISA"> | <img src="docs/screenshots/4-entrega.webp" width="180" alt="Datos de entrega"> |
| **3 · Resumen (Backdrop)** | **4 · En proceso** | **4 · Estado final** | **5 · Producto actualizado** |
| <img src="docs/screenshots/5-resumen.webp" width="180" alt="Resumen en un Backdrop de Material"> | <img src="docs/screenshots/6-en-proceso.webp" width="180" alt="Pago en proceso con polling"> | <img src="docs/screenshots/7-resultado.webp" width="180" alt="Pago aprobado"> | <img src="docs/screenshots/8-producto-actualizado.webp" width="180" alt="Producto con el stock actualizado"> |

1. **Producto:** descripción, precio y unidades en stock. Se elige la cantidad y se pulsa «Pagar con tarjeta de crédito».
2. **Tarjeta y entrega:** un modal valida la tarjeta (Luhn, vencimiento, CVC), detecta VISA o MasterCard y muestra su logo. Después pide los datos de entrega.
3. **Resumen:** un Backdrop de Material con el producto, la tarifa base y el envío. Al pagar, la transacción se crea en PENDING y se cobra.
4. **Estado final:** aprobado, rechazado o error. Siempre dice si hubo cobro.
5. **Producto:** vuelve con el stock recargado desde la API y un aviso de compra confirmada.

Si el usuario recarga la página en cualquier paso, la app retoma donde iba.

---

## Stack

| Capa | Tecnología |
|---|---|
| Frontend | React 19 + Redux Toolkit (Flux) + React Router 7 · Vite · TypeScript · CSS propio con Grid y Flexbox |
| Backend | NestJS 11 · TypeScript · Arquitectura hexagonal (Ports & Adapters) · Railway Oriented Programming con `neverthrow` |
| Base de datos | PostgreSQL 16 + Prisma 7 |
| Tests | Jest en front y back (unitarios, e2e e integración contra PostgreSQL) · Testing Library |
| Cloud | AWS: CloudFront, S3, EC2, RDS, Secrets Manager, ECR, CloudWatch · IaC con AWS CDK (TypeScript) |
| CI | GitHub Actions: lint, tests con umbral de cobertura y build de los tres proyectos |

---

## Arquitectura en AWS

Todo vive en **una sola stack de CDK** en `us-east-2` (Ohio); solo CloudFront es global.

![Arquitectura en AWS: CloudFront, S3, VPC con EC2 y RDS en us-east-2, Secrets Manager, ECR, CloudWatch Logs, Systems Manager, IAM, CloudFormation y Lambda](docs/diagrams/aws-architecture.png)

**Cómo se usa en una compra:** ① el navegador habla siempre con CloudFront por HTTPS. ② Las páginas salen de S3; una CloudFront Function lleva cualquier ruta de la SPA a `index.html`. ③ Todo lo que empieza por `/api/` va a la EC2, que solo acepta tráfico de CloudFront. ④ La API guarda y lee en RDS, que no tiene salida a internet. ⑤ La API cobra en la pasarela con la llave privada. La tarjeta nunca pasa por AWS: el navegador la tokeniza directo con la pasarela.

### Qué servicio se usa y en qué momento

| Servicio | Para qué | Cuándo se usa | Costo aprox./mes |
|---|---|---|---|
| **CloudFront** | Única puerta de entrada: HTTPS, caché de la SPA, HTTP/3 y headers de seguridad (HSTS, CSP, `X-Frame-Options`) con *Response Headers Policies* | En cada visita y en cada llamada a la API | ~US$0 (capa gratuita) |
| **CloudFront Function** | Lleva `/products/:id` y cualquier ruta de la SPA a `index.html` | En cada carga de página | ~US$0 |
| **S3** | Guarda la SPA compilada; es privado y solo CloudFront lo lee (OAC) | En cada carga de página (si no está en caché) | ~US$0 |
| **EC2** t4g.micro (ARM) | Corre la API en Docker como servicio de `systemd`, que se reinicia solo | Siempre encendida; atiende `/api/*` | ~US$6 + ~US$3,6 por la IPv4 pública |
| **VPC** | 2 subredes públicas (EC2) y 2 aisladas (RDS), *security groups*, sin NAT Gateway | Siempre | US$0 |
| **RDS** PostgreSQL 16 | Productos, clientes, transacciones y entregas; cifrada, sin acceso público | En cada operación de la API | ~US$12 + ~US$2 de disco |
| **Secrets Manager** | Contraseña de la base (generada por CDK) y URL y llaves de la pasarela | Cuando la API arranca o se reinicia | ~US$0,80 |
| **ECR** | Guarda la imagen Docker de la API | Al desplegar (se sube) y al arrancar la EC2 (se descarga) | ~US$0 |
| **CloudWatch Logs** | Logs JSON de la API con `requestId`, consultables con Logs Insights | En cada petición; se guardan 7 días | ~US$0 |
| **IAM** | Rol de la EC2 con permisos mínimos: leer sus 2 secretos, bajar su imagen y escribir sus logs | Siempre | US$0 |
| **Systems Manager** | Entrar a la EC2 sin SSH (Session Manager) y elegir la última AMI de Amazon Linux | Solo en mantenimiento y al desplegar | US$0 |
| **CloudFormation + CDK** | Crea, actualiza y borra todo desde `infra/` | Solo al desplegar | US$0 |
| **Lambda** (de CDK) | Sube la SPA a S3 e invalida la caché de CloudFront; vacía el bucket al destruir la stack | Solo al desplegar o destruir | ~US$0 |

**Total: unos US$25 al mes**, cubiertos con los créditos de la cuenta. `npx cdk destroy` borra todo.

**Lo que dejamos fuera a propósito:**
- **NAT Gateway:** costaría unos US$32 al mes. La EC2 sale a internet por su IP pública y RDS no necesita salir.
- **ALB, ECS o Fargate:** con una sola instancia sobran. CloudFront ya da HTTPS y un único punto de entrada.
- **Dominio propio con Route 53 y ACM:** CloudFront ya entrega un certificado válido en `*.cloudfront.net`.

### Qué pasa al desplegar

```mermaid
flowchart LR
  dev(["npx cdk deploy"]) --> build["CDK compila la imagen Docker (ARM)<br/>y empaqueta la SPA"]
  build --> assets["Sube los artefactos<br/>imagen → ECR · SPA → S3 de CDK"]
  assets --> cfn["CloudFormation crea o actualiza<br/>VPC, RDS, EC2, CloudFront, secretos…"]
  cfn --> ec2boot["La EC2 arranca: lee los secretos,<br/>baja la imagen, aplica las migraciones<br/>por SSL y levanta la API"]
  cfn --> spa["Lambda de CDK sube la SPA al bucket<br/>e invalida la caché de CloudFront"]
```

---

## Arquitectura del backend: hexagonal + ROP

```
src/
  domain/           TypeScript puro: modelos, reglas de negocio, errores y puertos (interfaces)
  application/      casos de uso: orquestan el dominio con Railway Oriented Programming
  infrastructure/   adaptadores: http (NestJS), database (Prisma), payment-gateway, logging, config
```

- **La única regla:** las dependencias apuntan hacia adentro. El dominio no importa NestJS, Prisma ni `fetch`. Los casos de uso dependen de **puertos** (`ProductRepository`, `PaymentGateway`…), y la infraestructura los implementa. Por eso los casos de uso se prueban con fakes en memoria, sin base de datos ni red.
- **Los controladores no tienen lógica:** validan el DTO, llaman al caso de uso y traducen el resultado a HTTP.
- **ROP con `neverthrow`:** cada paso devuelve `Ok` o `Err`. El primer error salta todos los pasos que siguen, sin `try/catch` ni `if` anidados. Los errores son valores tipados del dominio (`OUT_OF_STOCK`, `PRODUCT_NOT_FOUND`…), y un solo lugar los convierte en códigos HTTP.

```ts
// application/create-transaction.ts (resumido)
return this.products
  .findById(input.productId)                                    // Ok(Product | null) | PERSISTENCE_ERROR
  .andThen((p) => (p ? ok(p) : err(productNotFound(input.productId))))   // | PRODUCT_NOT_FOUND
  .andThen((p) => ensureStock(p, input.quantity))               // | OUT_OF_STOCK
  .andThen((p) => this.customers.findOrCreate(input.customer).map((c) => ({ p, c })))
  .andThen(({ p, c }) => this.transactions.createPending({ /* montos calculados en el dominio */ }));
```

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
  loop el servidor, cada 3 s
    A->>P: ¿resultado de los cobros pendientes?
    A->>D: si es final: estado + stock + entrega (una sola transacción)
  end
  loop el front, cada 2, 2, 3, 5 s…
    F->>A: GET /transactions/:id
    A-->>F: estado (solo lectura)
  end
```

**La tarjeta nunca llega a la API:** el navegador la tokeniza directamente con la pasarela y solo envía el token. De la tarjeta se guardan únicamente la marca y los últimos 4 dígitos.

---

## Modelo de datos

```mermaid
erDiagram
  products ||--o{ transactions : "se compra en"
  customers ||--o{ transactions : "paga"
  transactions ||--|| deliveries : "genera"
  products ||--o{ deliveries : "se entrega en"
  customers ||--o{ deliveries : "recibe"
  products {
    uuid id PK
    string sku UK
    string name
    string description
    string image_url
    int price_in_cents "CHECK > 0"
    char3 currency "COP"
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
    string status_message
    timestamptz payment_started_at "reserva del cobro"
    string gateway_transaction_id UK
    string card_brand
    char4 card_last_four
    timestamptz finalized_at
  }
  deliveries {
    uuid id PK
    uuid transaction_id FK, UK
    uuid product_id FK
    uuid customer_id FK
    string recipient_name
    string phone_number
    string address_line
    string city "municipio DIVIPOLA"
    string region "departamento DIVIPOLA"
    string postal_code
    enum status "PENDING ASSIGNED ON_HOLD CANCELLED"
    string status_reason
  }
```

**Por qué así:**
- **Las cuatro entidades que pide la prueba** (stock/productos, transacciones, clientes y entregas) son tablas propias, cada una con su recurso en la API.
- **La transacción guarda una copia de los montos** (producto, tarifa base, envío y total) en el momento de la compra. Si mañana cambia un precio o una tarifa, el historial no cambia.
- **Montos en centavos y enteros** ($189.900 COP = `18990000`), para evitar errores de redondeo.
- **`payment_started_at`** permite reservar el cobro con un `UPDATE` condicional: es lo que hace imposible cobrar dos veces.
- **Una entrega por transacción** (`transaction_id` único). Se crea en PENDING junto con la transacción y pasa a ASSIGNED, ON_HOLD o CANCELLED según el resultado del pago.
- **Los `CHECK` viven en la base de datos:** stock ≥ 0, precio > 0, cantidad > 0 y total = suma. Se cumplen aunque el código falle.
- **De la tarjeta solo se guardan la marca y los últimos 4 dígitos.**

---

## API

Prefijo `/api/v1`. **Swagger:** https://d2mwssdkhe0cnx.cloudfront.net/api/docs. Cada endpoint trae sus ejemplos, sus validaciones y sus errores posibles. **Postman:** se importa el OpenAPI desde `/api/docs-json` (*Import → Link*).

| Recurso que pide la prueba | Método y ruta | Qué hace |
|---|---|---|
| **stock** (productos) | `GET /products` · `GET /products/:id` · `GET /products/:id/stock` | Catálogo, detalle y solo el stock disponible |
| **transactions** | `POST /transactions` → 201 | Crea la transacción en PENDING (los montos los calcula el servidor) |
| | `POST /transactions/:id/payment` → 202 | Envía el cobro con el token de la tarjeta |
| | `GET /transactions/:id` | Estado (polling). Solo lee: el cierre lo hace el servidor |
| **customers** | `GET /customers/:id` | Cliente, con email y celular enmascarados |
| **deliveries** | `GET /deliveries/:id` | Estado de la entrega |
| — | `GET /checkout/config` | Tarifas, llave pública y tokens de aceptación |
| — | `GET /locations` | Departamentos y municipios de Colombia (DIVIPOLA del DANE) |
| — | `GET /health` | Estado de la API y de la base de datos |

**Validaciones de la vida real:**
- **Se rechaza cualquier campo no declarado**, como un precio o un número de tarjeta enviado por error.
- **La cantidad va de 1 a 10** y nunca puede superar el stock (409).
- **Formatos:** email válido; celular colombiano de 10 dígitos que empieza por 3; departamento y ciudad de la DIVIPOLA, con la ciudad dentro de su departamento.
- **Pagos:** una transacción ya pagada no se vuelve a cobrar (409).

**Errores:** todos responden `{ "error": { "code", "message", "details?", "requestId" } }`. El catálogo completo, con un ejemplo por código, está en Swagger. Un pago rechazado **no** es un error HTTP: es el estado `DECLINED` de la transacción.

---

## Decisiones de negocio

| Tema | Decisión |
|---|---|
| **Tarifas** | Base **$3.000** y envío **$10.000 COP**, fijas por compra (no por unidad). Se configuran con `BASE_FEE_IN_CENTS` y `DELIVERY_FEE_IN_CENTS`. |
| **Stock** | Se descuenta **solo cuando el pago queda APPROVED**, con un `UPDATE … WHERE stock >= qty` dentro de la misma transacción de base de datos que cierra el pago. Se valida antes de crear la transacción y otra vez antes de cobrar. Un pago rechazado no toca el stock. |
| **Pagado pero agotado** | Si dos clientes pagan las últimas unidades a la vez, el segundo queda APPROVED con la entrega en **ON_HOLD** (requiere reembolso) y el stock nunca queda negativo. |
| **Doble cobro** | Imposible: antes de cobrar se reserva el pago con un `UPDATE` condicional, y solo una petición lo gana. |
| **Pasarela que no responde** | Se busca el cobro por referencia. Si existe, se registra. Si no existe, la transacción cierra en ERROR (sin cargo). Si tampoco se puede consultar, queda PENDING y el polling lo resuelve. |
| **Polling, no webhook** | La URL de eventos se configura en un dashboard compartido que pide VPN. En su lugar, **el servidor revisa cada 3 s** las transacciones con el cobro enviado y las cierra (estado, stock y entrega): la compra termina aunque el cliente cierre la pestaña, y el `GET` del front solo lee. |
| **Catálogo** | Se siembran 5 productos (sin endpoint de creación), así que hay una pantalla de catálogo antes del producto. |
| **Clientes** | Se reutilizan por email **sin sobrescribir** sus datos: desde un checkout anónimo nadie puede cambiar los de otra persona. |
| **Direcciones** | Departamento y ciudad solo de la DIVIPOLA del DANE, para que no entren datos mal escritos. |

---

## Frontend

- **Flux con Redux Toolkit:** los componentes solo hacen `dispatch`; los thunks hablan con `services/` y los slices deciden el estado. Ningún componente llama a `fetch`.
- **El checkout es una máquina de pasos** (`PRODUCT → CARD → DELIVERY → SUMMARY → RESULT`) que se abre sobre la página del producto:
  - un modal (bottom sheet en móvil) con la tarjeta y la entrega;
  - el resumen como **Backdrop de Material**;
  - la pantalla de resultado, con polling.
- **Resiliente a recargas:** en `localStorage` solo se guarda el progreso no sensible (paso, producto, cantidad, entrega, marca y últimos 4, transacción).
  - Si se recarga durante el pago, retoma el polling.
  - Si se recarga antes, vuelve a pedir la tarjeta con la entrega ya llena.
- **Sin cobros dobles:** el botón se bloquea mientras se envía. Si el cobro ya salió (doble clic, otra pestaña, recarga), la app solo consulta el estado.
- **Cada error tiene su respuesta en la UI:**
  - stock agotado → ajusta la cantidad;
  - tarjeta rechazada → vuelve al paso de la tarjeta;
  - pasarela caída → ofrece «Reintentar»;
  - 429 → indica cuánto esperar.
- **Validación en vivo:** Luhn, VISA/MasterCard por BIN (con logo), vencimiento, CVC y los mismos formatos que valida el backend. Los errores aparecen al salir del campo.
- **Departamento y ciudad sin texto libre:** se eligen con buscadores accesibles (combobox ARIA) sobre la DIVIPOLA (33 departamentos y 1.122 municipios). La búsqueda ignora tildes y mayúsculas, y la ciudad se filtra por departamento.
- **Mobile first:** probado en 375 × 667 (iPhone SE) sin scroll horizontal. En escritorio, el catálogo tiene 3 columnas y el modal se centra.
- **Accesibilidad:** botones de 44 px, foco atrapado en los diálogos, `aria-live` en el estado del pago y respeto por `prefers-reduced-motion`.
- **Imágenes:** ilustraciones WebP propias de menos de 10 KB, con `width` y `height` fijos y `loading="lazy"`.
- **Probado en Chrome, Firefox y WebKit (Safari)** con compras reales contra el sandbox.

---

## Seguridad

- **Mozilla Observatory: A+ (110/100), 12 de 12 pruebas.** [Ver el análisis](https://developer.mozilla.org/en-US/observatory/analyze?host=d2mwssdkhe0cnx.cloudfront.net).
- **Datos de la tarjeta:**
  - el número y el CVC nunca llegan a la API, porque el navegador los tokeniza directo con la pasarela;
  - el token vive solo en memoria;
  - en la base solo quedan la marca y los últimos 4 dígitos.
- **Llaves:**
  - en local, solo en el `.env` del backend (no se versiona; hay un `.env.example` sin valores);
  - en AWS, en **Secrets Manager**, nunca en el código ni en la plantilla;
  - la firma de integridad del cobro se calcula en el servidor.
- **Headers:**
  - CloudFront agrega HSTS, CSP (que solo permite la pasarela como origen externo), `X-Frame-Options: DENY`, `nosniff` y `Referrer-Policy`;
  - la API además usa `helmet`;
  - HTTP redirige a HTTPS.
- **Red:**
  - la EC2 solo acepta tráfico de CloudFront y no tiene SSH (se entra con Session Manager);
  - RDS está en una subred aislada, cifrada, y la API se conecta por TLS verificando el certificado.
- **Rate limiting:** 120 solicitudes por minuto por IP y **10 por minuto** para crear y pagar transacciones. Detrás de CloudFront se cuenta la IP real del cliente.
- **Datos personales:** el email y el celular se enmascaran en las respuestas. Los errores 500 no exponen detalles internos y los logs redactan los datos sensibles.

---

## Logs y trazabilidad

- **Logs estructurados (pino):** JSON de una línea en producción, que se consulta por campo en CloudWatch Logs Insights.
- **Un `requestId` por petición:** viene del `X-Request-Id` o del id de CloudFront. Se devuelve en la cabecera y en los errores, y aparece en todos los logs de esa petición.
- **Eventos del pago** con la referencia `TX-…`: creada, cobro reservado, cada llamada a la pasarela con su latencia, cobro registrado y transacción cerrada.
- **Sin datos sensibles:** tokens, llaves, firmas, `Authorization`, email, teléfono, nombre y dirección se redactan (`[REDACTED]`) aunque se intenten registrar.

```
fields @timestamp, msg, status, durationMs
| filter reference = "TX-G3NRF7HR" or requestId = "3b1f6a52-…"
| sort @timestamp asc
```

---

## Tests y cobertura

Todo con **Jest**. Los dos proyectos fallan si la cobertura baja del 80 %, también en la CI.

| Proyecto | Tests | Statements | Branches | Functions | Lines |
|---|---|---|---|---|---|
| **Backend** (unitarios) | 238 | **98,84 %** | **89,31 %** | **99,09 %** | **99,2 %** |
| **Frontend** | 208 | **99,88 %** | **97,28 %** | **100 %** | **99,87 %** |

Además:
- **Backend e2e:** 13 tests sobre la app completa (compra completa, 409, 400 con todos los campos, ciudad fuera de su departamento, `GET /locations`, rate limiting y `requestId`).
- **Backend contra PostgreSQL real:** 10 tests (reserva del cobro y cierre idempotente bajo concurrencia, stock nunca negativo, `CHECK`).
- **Infraestructura:** 11 tests sobre la plantilla de CDK (sin NAT, RDS privada, puertos cerrados, headers y caché).
- **Navegador real contra el sandbox, en producción:** Chrome, Firefox y WebKit a 375 × 667, con compra aprobada, rechazada, «Intentar con otra tarjeta» y recargas a mitad del pago.

```bash
cd backend && npm run test:cov && npm run test:e2e && npm run test:int
cd frontend && npm run test:cov
cd infra && npm test
```

---

## Correr el proyecto localmente

Requisitos: **Node 24 LTS** (`.nvmrc`) y **Docker**.

```bash
docker compose up -d                 # PostgreSQL en localhost:5432
cd backend
cp .env.example .env                 # completar la URL y las llaves del sandbox de la pasarela
npm install                          # también genera el cliente de Prisma
npm run db:migrate && npm run db:seed   # tablas y los 5 productos (db:seed:reset restaura el stock)
npm run start:dev                    # http://localhost:3000/api/docs

cd ../frontend                       # en otra terminal
npm install
npm run dev                          # http://localhost:5173 (las llamadas a /api van al backend)
```

| Variable (`backend/.env`) | Ejemplo | Para qué |
|---|---|---|
| `PORT` | `3000` | Puerto de la API |
| `DATABASE_URL` | `postgresql://checkout:checkout@localhost:5432/checkout` | PostgreSQL |
| `PAYMENT_API_URL` | URL del sandbox | API de la pasarela |
| `PAYMENT_PUBLIC_KEY` · `PAYMENT_PRIVATE_KEY` · `PAYMENT_INTEGRITY_KEY` | llaves del sandbox | Tokenizar, cobrar y firmar |
| `BASE_FEE_IN_CENTS` · `DELIVERY_FEE_IN_CENTS` | `300000` · `1000000` | Tarifas fijas por compra |
| `TRUST_PROXY_HOPS` | `0` en local, `1` detrás de CloudFront | IP real del cliente para el rate limiting |

La API valida todas las variables al arrancar y no inicia si falta alguna.

---

## Despliegue

```bash
cd frontend && npm run build                    # la SPA que se publica en S3
cd ../infra
PAYMENT_GATEWAY_ORIGIN=https://<host-de-la-pasarela> npx cdk deploy
# Una sola vez: cargar la URL y las llaves de la pasarela en el secreto checkout/payment-gateway
```

El detalle de lo que pasa en cada paso está en [Arquitectura en AWS](#qué-pasa-al-desplegar). Los archivos con hash de la SPA se cachean un año y el `index.html` se revalida en cada visita, así que un despliegue nuevo se ve de inmediato.

---

## Estructura del repositorio

```
backend/
  prisma/              schema, migraciones (con CHECK) y seed de 5 productos
  scripts/             generador de departamentos y municipios (DIVIPOLA)
  src/domain/          modelos, reglas, errores y puertos (TypeScript puro)
  src/application/     casos de uso con ROP
  src/infrastructure/  adaptadores: http, database (Prisma), payment-gateway, logging, config
  test/                e2e e integración
frontend/
  src/store/           Redux: productos, checkout, ubicaciones y persistencia en localStorage
  src/pages/           catálogo y producto (una por ruta)
  src/components/      modal de tarjeta y entrega, resumen (Backdrop), resultado y ui/
  src/services/        API propia y tokenización en la pasarela
  src/utils/           reglas puras: tarjeta, entrega, dinero, polling
infra/                 AWS CDK: red, RDS, EC2, CloudFront + S3, secretos y logs
docs/                  arquitectura (HTML) y capturas
.github/workflows/     CI
```

El proyecto se construyó **por features, con un PR por etapa** (setup → productos → transacciones y pagos → infraestructura → frontend → ubicaciones) y commits pequeños que muestran el avance.

---

## Uso de IA

Usé **Claude Code** (asistente de IA por CLI) como par de programación durante todo el proyecto.

**Las decisiones fueron mías:**
- el stack y la arquitectura;
- las reglas de negocio: cuándo se descuenta el stock, las tarifas, el catálogo y que la cantidad la elija el cliente;
- validar con `class-validator` en vez de `zod`;
- trabajar con un PR por feature;
- cuidar el costo en AWS;
- y cambios como que departamento y ciudad se elijan de una lista oficial en vez de escribirse.

**Para qué usé el asistente:**
- **Explorar el sandbox** de la pasarela antes de diseñar, para entender su comportamiento real: respuestas lentas, errores 504 en HTML y tokens de aceptación de un solo uso.
- **Implementar** backend, frontend e infraestructura en commits pequeños, con tests desde el primer día.
- **Revisar el código** con criterios de seguridad (OWASP) y corregir cada hallazgo en el mismo PR.
- **Probar de punta a punta:** compras reales contra el sandbox en Chrome, Firefox y WebKit, revisión de los logs de producción en busca de datos sensibles y Mozilla Observatory.

**Cómo se verificó todo lo generado:**
- lint, tipos y la suite de tests en cada commit;
- cobertura mínima de 80 % en front y back;
- CI en cada PR;
- pruebas en el navegador real antes de cada merge.

Varios bugs se encontraron así, antes de llegar a producción. Por ejemplo, los tokens de aceptación se cacheaban y la segunda compra fallaba, y el contenedor no podía leer el certificado de RDS.

