/** Uygulama ayarları ortam değişkenlerinden okunur; gizli anahtar kodda durmaz. */
export interface AppConfig {
  port: number;
  /** QR ve JSON-LD içindeki adresler için dışarıdan görünen adres (ör. https://minidpp.duckdns.org). */
  publicBaseUrl: string | null;
  jwt: { secret: Uint8Array; issuer: string; audience: string };
}

export const APP_CONFIG = Symbol("APP_CONFIG");

export function loadAppConfig(env: NodeJS.ProcessEnv = process.env): AppConfig {
  const secret = env.JWT_SECRET ?? "";
  if (secret.length < 32) {
    throw new Error("JWT_SECRET en az 32 karakter olmalı.");
  }
  return {
    port: Number(env.PORT ?? 5031),
    publicBaseUrl: env.PUBLIC_BASE_URL?.replace(/\/+$/, "") || null,
    jwt: {
      secret: new TextEncoder().encode(secret),
      issuer: env.JWT_ISSUER ?? "mini-dpp",
      audience: env.JWT_AUDIENCE ?? "mini-dpp-mcp",
    },
  };
}
