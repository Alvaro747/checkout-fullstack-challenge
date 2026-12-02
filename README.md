# Checkout FullStack Challenge

SPA móvil para comprar un producto pagándolo con tarjeta de crédito a través de una pasarela de pagos (sandbox): catálogo → producto → tarjeta y entrega → resumen → resultado → producto con el stock actualizado.

> 🚧 En construcción. Este README se completará con el modelo de datos, la documentación de la API (Swagger y Postman), los resultados de cobertura y los links del despliegue.

## Stack

| Capa | Tecnología |
|---|---|
| Frontend | React + Redux Toolkit (Vite, TypeScript) |
| Backend | NestJS (TypeScript) · Arquitectura hexagonal · Railway Oriented Programming |
| Base de datos | PostgreSQL + Prisma |
| Tests | Jest (frontend y backend) |
| Cloud | AWS: CloudFront + S3 (SPA), EC2 (API), RDS (PostgreSQL) · IaC con AWS CDK |

## Estructura

```
backend/    API NestJS
frontend/   SPA React
infra/      AWS CDK
docs/       Arquitectura y colección de Postman
```

## Arquitectura

El diseño completo (pantallas, modelo de datos, estados, API, catálogo de errores y decisiones) está en [`docs/arquitectura.html`](docs/arquitectura.html). Descárgalo y ábrelo en el navegador.

## Desarrollo local

Requisitos: Node 20 (`.nvmrc`) y Docker.

```bash
docker compose up -d   # PostgreSQL en localhost:5432
```
