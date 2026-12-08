import { Inject, Injectable, UnauthorizedException, type CanActivate, type ExecutionContext } from "@nestjs/common";
import type { Request, Response } from "express";
import type { AuthUser } from "../auth.js";
import { AuthService } from "./auth.service.js";

/** Guard'dan geçen isteğe kullanıcı ve ham token eklenir. */
export interface AuthenticatedRequest extends Request {
  user: AuthUser;
  token: string; // veri API'sine (api/) aynen iletilir
}

/**
 * "Authorization: Bearer <token>" başlığını doğrular.
 * Geçersizse 401 ve WWW-Authenticate başlığı döner (OAuth/Bearer standardı).
 */
@Injectable()
export class JwtAuthGuard implements CanActivate {
  constructor(@Inject(AuthService) private readonly auth: AuthService) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const http = context.switchToHttp();
    const req = http.getRequest<AuthenticatedRequest>();
    const header = req.headers.authorization ?? "";
    const token = header.startsWith("Bearer ") ? header.slice(7) : "";
    try {
      req.user = await this.auth.verify(token);
      req.token = token;
      return true;
    } catch {
      http.getResponse<Response>().setHeader("WWW-Authenticate", 'Bearer realm="mini-dpp"');
      throw new UnauthorizedException("Geçerli bir JWT gerekli.");
    }
  }
}
