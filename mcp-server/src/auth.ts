// JWT ile kimlik doğrulama. JwtAuthProjectApi'deki TokenService ile aynı mantık:
// HS256 imza, issuer/audience kontrolü, "role" claim'i ve süre sınırı.
import { scryptSync, randomBytes, timingSafeEqual } from "node:crypto";
import { SignJWT, jwtVerify } from "jose";
import type { NextFunction, Request, Response } from "express";

export type Role = "tuketici" | "yetkili";

export interface AuthUser {
  username: string;
  role: Role;
}

interface StoredUser extends AuthUser {
  salt: string;
  hash: string;
}

export interface AuthConfig {
  secret: Uint8Array;
  issuer: string;
  audience: string;
  expireMinutes: number;
  users: StoredUser[];
}

/** Ortam değişkenlerinden ayarları okur. Gizli anahtar kodda değil, .env / sunucu ayarında durur. */
export function loadAuthConfig(env = process.env): AuthConfig {
  const secret = env.JWT_SECRET ?? "";
  if (secret.length < 32) {
    throw new Error("JWT_SECRET en az 32 karakter olmalı.");
  }

  // AUTH_USERS biçimi: "kullanici:rol:salt:hash,kullanici2:rol:salt:hash"
  // Satırı üretmek için: npm run hash-password -- <kullanici> <rol> <sifre>
  const users = (env.AUTH_USERS ?? "")
    .split(",")
    .map((entry) => entry.trim())
    .filter(Boolean)
    .map((entry) => {
      const [username, role, salt, hash] = entry.split(":");
      if (!username || !salt || !hash || (role !== "tuketici" && role !== "yetkili")) {
        throw new Error(`AUTH_USERS içinde hatalı kayıt: ${username ?? entry}`);
      }
      return { username, role, salt, hash } satisfies StoredUser;
    });

  return {
    secret: new TextEncoder().encode(secret),
    issuer: env.JWT_ISSUER ?? "mini-dpp",
    audience: env.JWT_AUDIENCE ?? "mini-dpp-mcp",
    expireMinutes: Number(env.JWT_EXPIRE_MINUTES ?? 60),
    users,
  };
}

/** Şifre düz metin saklanmaz: scrypt ile tuzlanmış özeti tutulur. */
export function hashPassword(password: string, salt = randomBytes(16).toString("hex")) {
  return { salt, hash: scryptSync(password, salt, 32).toString("hex") };
}

/** Kullanıcı adı ve şifre doğruysa kullanıcıyı döner. Karşılaştırma sabit sürelidir. */
export function checkCredentials(config: AuthConfig, username: string, password: string): AuthUser | null {
  const user = config.users.find((u) => u.username === username);
  if (!user) return null;
  const actual = Buffer.from(hashPassword(password, user.salt).hash, "hex");
  const expected = Buffer.from(user.hash, "hex");
  return actual.length === expected.length && timingSafeEqual(actual, expected)
    ? { username: user.username, role: user.role }
    : null;
}

export async function createToken(config: AuthConfig, user: AuthUser): Promise<string> {
  return new SignJWT({ role: user.role })
    .setProtectedHeader({ alg: "HS256" })
    .setSubject(user.username)
    .setIssuer(config.issuer)
    .setAudience(config.audience)
    .setIssuedAt()
    .setExpirationTime(`${config.expireMinutes}m`)
    .sign(config.secret);
}

/** İmzayı, süreyi, issuer ve audience değerlerini kontrol eder; geçersizse hata fırlatır. */
export async function verifyToken(config: AuthConfig, token: string): Promise<AuthUser> {
  const { payload } = await jwtVerify(token, config.secret, {
    issuer: config.issuer,
    audience: config.audience,
    algorithms: ["HS256"],
  });
  const role = payload.role;
  if (!payload.sub || (role !== "tuketici" && role !== "yetkili")) {
    throw new Error("Token içinde geçerli kullanıcı veya rol yok.");
  }
  return { username: payload.sub, role };
}

/** Express ara katmanı: "Authorization: Bearer <token>" başlığı yoksa ya da geçersizse 401 döner. */
export function requireJwt(config: AuthConfig) {
  return async (req: Request, res: Response, next: NextFunction) => {
    const header = req.headers.authorization ?? "";
    const token = header.startsWith("Bearer ") ? header.slice(7) : "";
    try {
      res.locals.user = await verifyToken(config, token);
      res.locals.token = token; // .NET API'ye aynen iletilecek
      next();
    } catch {
      res
        .status(401)
        .set("WWW-Authenticate", 'Bearer realm="mini-dpp"')
        .json({ jsonrpc: "2.0", error: { code: -32001, message: "Geçerli bir JWT gerekli." }, id: null });
    }
  };
}
