# NestJS + Prisma (SQLite). better-sqlite3 hazır paket bulunamazsa kaynak koddan derlenir;
# bunun için derleme aşamasında python3, make ve g++ kurulur (son imaja girmez).
FROM node:22-bookworm-slim AS build
RUN apt-get update && apt-get install -y --no-install-recommends python3 make g++ openssl \
    && rm -rf /var/lib/apt/lists/*
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci
COPY . .
RUN npm run build && npm prune --omit=dev && npm cache clean --force

FROM node:22-bookworm-slim
# Prisma'nın migration motoru OpenSSL'e ihtiyaç duyar.
RUN apt-get update && apt-get install -y --no-install-recommends openssl \
    && rm -rf /var/lib/apt/lists/*
WORKDIR /app
ENV NODE_ENV=production PORT=8080 DATABASE_URL=file:/data/minidpp.db
COPY --from=build /app/package.json ./
COPY --from=build /app/node_modules ./node_modules
COPY --from=build /app/dist ./dist
COPY prisma ./prisma
COPY prisma.config.ts ./
RUN mkdir -p /data && chown node:node /data
USER node
EXPOSE 8080
# Açılışta bekleyen migration'lar uygulanır, sonra API başlar.
CMD ["sh", "-c", "npx prisma migrate deploy && node dist/main.js"]
