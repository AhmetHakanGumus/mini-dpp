// Uygulama ayarları tek yerde okunur ve NestJS'e "APP_CONFIG" adıyla verilir.
// Servisler ayarı process.env'den değil, enjekte edilen bu nesneden alır (test etmesi kolay).
import { loadAuthConfig, type AuthConfig } from "./auth.js";

export const APP_CONFIG = Symbol("APP_CONFIG");

export interface AppConfig {
  auth: AuthConfig;
  apiUrl: string; // veri API'sinin iç adresi (Docker'da http://api:8080)
  publicBaseUrl: string; // kullanıcıya gösterilen linkler için dış adres
  port: number;
  host: string;
  allowedHosts: string[] | null; // null: Host başlığı kontrol edilmez
}

export function loadAppConfig(env = process.env): AppConfig {
  const apiUrl = env.DPP_API_URL ?? "http://localhost:5031";
  return {
    auth: loadAuthConfig(env),
    apiUrl,
    publicBaseUrl: env.PUBLIC_BASE_URL ?? apiUrl,
    port: Number(env.PORT ?? 3001),
    host: env.HOST ?? "127.0.0.1",
    allowedHosts: env.ALLOWED_HOSTS ? env.ALLOWED_HOSTS.split(",").map((h) => h.trim()) : null,
  };
}
