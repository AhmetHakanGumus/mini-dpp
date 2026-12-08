import { Inject, Injectable, type NestMiddleware } from "@nestjs/common";
import type { NextFunction, Request, Response } from "express";
import { jwtVerify } from "jose";
import { APP_CONFIG, type AppConfig } from "../config.js";

export const AUTHORIZED_ROLE = "yetkili";

export interface AuthUser {
  username: string;
  role: string;
}

export type AuthRequest = Request & { user?: AuthUser };

/**
 * Token, giriş servisi (mcp-server, NestJS) tarafından aynı anahtarla imzalanır; burada yalnızca
 * doğrulanır. İmza, issuer, audience ve süre kontrol edilir; yalnızca HS256 kabul edilir.
 */
export async function verifyToken(config: AppConfig, token: string): Promise<AuthUser | null> {
  try {
    const { payload } = await jwtVerify(token, config.jwt.secret, {
      issuer: config.jwt.issuer,
      audience: config.jwt.audience,
      algorithms: ["HS256"],
      clockTolerance: 30,
    });
    if (typeof payload.sub !== "string" || typeof payload.role !== "string") return null;
    return { username: payload.sub, role: payload.role };
  } catch {
    return null;
  }
}

/**
 * Bearer token varsa ve geçerliyse req.user'ı doldurur. Geçersiz token herkese açık uçlarda
 * misafir sayılır; yetki gereken uçlar RolesGuard veya pasaport kontrolüyle reddeder.
 */
@Injectable()
export class JwtMiddleware implements NestMiddleware {
  constructor(@Inject(APP_CONFIG) private readonly config: AppConfig) {}

  async use(req: AuthRequest, _res: Response, next: NextFunction) {
    const header = req.headers.authorization ?? "";
    if (header.startsWith("Bearer ")) {
      req.user = (await verifyToken(this.config, header.slice(7).trim())) ?? undefined;
    }
    next();
  }
}
