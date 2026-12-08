import { Inject, Injectable } from "@nestjs/common";
import { APP_CONFIG, type AppConfig } from "../config.js";
import { checkCredentials, createToken, verifyToken, type AuthUser } from "../auth.js";

export interface LoginResult {
  access_token: string;
  token_type: "Bearer";
  expires_in: number;
  role: AuthUser["role"];
}

/** Şifre kontrolü ve token üretme/doğrulama. Asıl kriptografi auth.ts'deki saf fonksiyonlarda. */
@Injectable()
export class AuthService {
  constructor(@Inject(APP_CONFIG) private readonly config: AppConfig) {}

  /** Bilgiler yanlışsa null döner. */
  async login(username: string, password: string): Promise<LoginResult | null> {
    const user = checkCredentials(this.config.auth, username, password);
    if (!user) return null;
    return {
      access_token: await createToken(this.config.auth, user),
      token_type: "Bearer",
      expires_in: this.config.auth.expireMinutes * 60,
      role: user.role,
    };
  }

  verify(token: string): Promise<AuthUser> {
    return verifyToken(this.config.auth, token);
  }
}
