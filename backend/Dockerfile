# syntax=docker/dockerfile:1

# ---------- Build ----------
FROM node:24-alpine AS build
WORKDIR /app
# prisma.config.ts exige DATABASE_URL incluso para generar el cliente; en el build basta un valor ficticio.
ENV DATABASE_URL=postgresql://build:build@localhost:5432/build
COPY package.json package-lock.json prisma.config.ts ./
COPY prisma ./prisma
RUN npm ci
COPY tsconfig.json tsconfig.build.json nest-cli.json ./
COPY src ./src
RUN npm run build

# ---------- Runtime ----------
FROM node:24-alpine
WORKDIR /app
# Sin avisos de actualización de npm/Prisma en los logs de arranque.
ENV NODE_ENV=production NPM_CONFIG_UPDATE_NOTIFIER=false PRISMA_HIDE_UPDATE_MESSAGE=true
# Se conserva el CLI de Prisma (migraciones) y tsx (seed): se ejecutan al arrancar el contenedor.
COPY --from=build --chown=node:node /app/node_modules ./node_modules
COPY --from=build --chown=node:node /app/dist ./dist
COPY --from=build --chown=node:node /app/src/generated ./src/generated
COPY --from=build --chown=node:node /app/prisma ./prisma
COPY --from=build --chown=node:node /app/package.json /app/prisma.config.ts ./
# Certificados raíz de Amazon RDS: la conexión a PostgreSQL va cifrada y verifica el certificado del servidor.
ADD https://truststore.pki.rds.amazonaws.com/global/global-bundle.pem /app/certs/rds-global-bundle.pem
# Permisos explícitos: la carpeta debe ser atravesable y el archivo solo de lectura para el usuario node.
RUN chmod 755 /app/certs && chmod 444 /app/certs/rds-global-bundle.pem
USER node
EXPOSE 3000
HEALTHCHECK --interval=30s --timeout=5s --start-period=60s --retries=3 \
  CMD wget -qO- http://localhost:3000/api/v1/health || exit 1
# Al arrancar: aplica migraciones pendientes, crea los productos que falten y levanta la API.
# El motor de migraciones de Prisma usa su propia sintaxis SSL; si hay MIGRATE_DATABASE_URL, la usa solo para migrar.
CMD ["sh", "-c", "DATABASE_URL=\"${MIGRATE_DATABASE_URL:-$DATABASE_URL}\" npx prisma migrate deploy && npx prisma db seed && node dist/main"]
