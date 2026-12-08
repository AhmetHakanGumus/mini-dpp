# NestJS + Prisma (SQLite). better-sqlite3 için hazır derlenmiş glibc paketi kullanılır.
FROM node:22-bookworm-slim AS build
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci
COPY . .
RUN npm run build

FROM node:22-bookworm-slim
WORKDIR /app
ENV NODE_ENV=production PORT=8080 DATABASE_URL=file:/data/minidpp.db
COPY package.json package-lock.json ./
RUN npm ci --omit=dev && npm cache clean --force
COPY --from=build /app/dist ./dist
COPY prisma ./prisma
COPY prisma.config.ts ./
RUN mkdir -p /data && chown node:node /data
USER node
EXPOSE 8080
# Açılışta bekleyen migration'lar uygulanır, sonra API başlar.
CMD ["sh", "-c", "npx prisma migrate deploy && node dist/main.js"]
