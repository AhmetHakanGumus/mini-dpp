import { Body, Controller, HttpCode, Inject, Post, UnauthorizedException } from "@nestjs/common";
import { z } from "zod";
import { AuthService, type LoginResult } from "./auth.service.js";

const LoginBody = z.object({
  username: z.string().min(1).max(100),
  password: z.string().min(1).max(200),
});

@Controller("auth")
export class AuthController {
  // @Inject açıkça yazıldı: tip meta verisi üretmeyen derleyicilerde (tsx/esbuild) de çalışsın.
  constructor(@Inject(AuthService) private readonly auth: AuthService) {}

  /** POST /auth/login  →  { access_token, token_type, expires_in, role } */
  @Post("login")
  @HttpCode(200)
  async login(@Body() body: unknown): Promise<LoginResult> {
    const parsed = LoginBody.safeParse(body);
    if (!parsed.success) {
      throw new UnauthorizedException("Geçersiz kullanıcı adı veya şifre.");
    }
    const result = await this.auth.login(parsed.data.username, parsed.data.password);
    if (!result) {
      throw new UnauthorizedException("Geçersiz kullanıcı adı veya şifre.");
    }
    return result;
  }
}

