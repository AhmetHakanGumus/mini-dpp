import {
  ForbiddenException,
  Injectable,
  UnauthorizedException,
  type CanActivate,
  type ExecutionContext,
} from "@nestjs/common";
import { AUTHORIZED_ROLE, type AuthRequest } from "./jwt.js";

/** Token yoksa veya geçersizse 401, rol yetkili değilse 403. */
export function assertAuthorized(req: AuthRequest, res: { setHeader(name: string, value: string): unknown }) {
  if (!req.user) {
    res.setHeader("WWW-Authenticate", 'Bearer realm="mini-dpp"');
    throw new UnauthorizedException("Geçerli bir JWT gerekli.");
  }
  if (req.user.role !== AUTHORIZED_ROLE) {
    throw new ForbiddenException("Bu işlem için yetkili rolü gerekli.");
  }
}

@Injectable()
export class AuthorizedRoleGuard implements CanActivate {
  canActivate(context: ExecutionContext): boolean {
    const http = context.switchToHttp();
    assertAuthorized(http.getRequest<AuthRequest>(), http.getResponse());
    return true;
  }
}
