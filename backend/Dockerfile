# syntax=docker/dockerfile:1

# ---------- Build ----------
FROM node:20-alpine AS build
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
FROM node:20-alpine
WORKDIR /app
ENV NODE_ENV=production
# Se conserva el CLI de Prisma (migraciones) y tsx (seed): se ejecutan al arrancar el contenedor.
COPY --from=build --chown=node:node /app/node_modules ./node_modules
COPY --from=build --chown=node:node /app/dist ./dist
COPY --from=build --chown=node:node /app/src/generated ./src/generated
COPY --from=build --chown=node:node /app/prisma ./prisma
COPY --from=build --chown=node:node /app/package.json /app/prisma.config.ts ./
USER node
EXPOSE 3000
HEALTHCHECK --interval=30s --timeout=5s --start-period=60s --retries=3 \
  CMD wget -qO- http://localhost:3000/api/v1/health || exit 1
# Al arrancar: aplica migraciones pendientes, crea los productos que falten y levanta la API.
CMD ["sh", "-c", "npx prisma migrate deploy && npx prisma db seed && node dist/main"]
