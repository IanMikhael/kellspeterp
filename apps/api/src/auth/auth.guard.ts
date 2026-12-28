import { CanActivate, ExecutionContext, Injectable, UnauthorizedException } from "@nestjs/common";
import type { Request } from "express";
import { AuthService } from "./auth.service";

@Injectable()
export class JwtAuthGuard implements CanActivate {
  constructor(private readonly authService: AuthService) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const req = context.switchToHttp().getRequest<Request & { user?: { userId: string; email: string; sessionExpiresAt: string } }>();
    const sessionHeader = req.headers["x-kells-session-id"];
    const authHeader = req.headers.authorization;

    // Jalur BFF: verifikasi sesi aktif di DB (mendukung revokasi instan)
    if (typeof sessionHeader === "string" && sessionHeader.length > 0) {
      const { accessToken, user } = await this.authService.ensureFreshAccessToken(sessionHeader);
      const payload = await this.authService.verifyAccessToken(accessToken);
      if (payload.sub !== user.userId) {
        throw new UnauthorizedException("Identitas token tidak cocok dengan sesi.");
      }
      req.user = user;
      return true;
    }

    // Jalur langsung Bearer JWT: verifikasi JWKS (signature, iss, aud, exp, sub)
    if (typeof authHeader === "string" && authHeader.startsWith("Bearer ")) {
      const token = authHeader.slice(7).trim();
      if (!token) {
        throw new UnauthorizedException("Access token kosong.");
      }
      const payload = await this.authService.verifyAccessToken(token);
      req.user = {
        userId: String(payload.sub),
        email: typeof payload.email === "string" ? payload.email : "",
        sessionExpiresAt: payload.exp ? new Date(payload.exp * 1000).toISOString() : "",
      };
      return true;
    }

    throw new UnauthorizedException("Autentikasi diperlukan.");
  }
}
