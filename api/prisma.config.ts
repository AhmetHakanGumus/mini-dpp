import { defineConfig } from "prisma/config";

// Veritabanı yolu ortam değişkeninden gelir; yoksa yerel geliştirme dosyası kullanılır.
export default defineConfig({
  schema: "prisma/schema.prisma",
  migrations: { path: "prisma/migrations" },
  datasource: { url: process.env.DATABASE_URL ?? "file:./dev.db" },
});
