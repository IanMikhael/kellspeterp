import { Injectable, Logger, UnauthorizedException } from "@nestjs/common";
import { createRemoteJWKSet, jwtVerify, type JWTPayload } from "jose";
import { PrismaService } from "../prisma/prisma.service";
import {
  decryptToken,
  encryptToken,
  generateOpaqueSessionId,
  hashSessionId,
} from "./crypto.util";
import type { AuthMeDto } from "./dto/auth.dto";

interface SupabaseTokenResponse {
  access_token: string;
  refresh_token: string;
  expires_in: number;
  user: {
    id: string;
    email?: string;
  };
}

const SESSION_TTL_MS = 7 * 24 * 60 * 60 * 1000; // 7 hari
const REFRESH_BUFFER_MS = 60 * 1000; // refresh 60 detik sebelum expired

@Injectable()
export class AuthService {
  private readonly logger = new Logger(AuthService.name);
  private readonly refreshInFlight = new Map<string, Promise<{ accessToken: string; tokenExpiresAt: Date }>>();
  private jwks?: ReturnType<typeof createRemoteJWKSet>;

  constructor(private readonly prisma: PrismaService) {}

  private getSupabaseUrl(): string {
    const url = process.env.SUPABASE_URL?.trim().replace(/\/$/, "");
    if (!url) throw new Error("SUPABASE_URL belum diset.");
    return url;
  }

  private getSupabaseAnonKey(): string {
    const key = process.env.SUPABASE_ANON_KEY?.trim();
    if (!key) throw new Error("SUPABASE_ANON_KEY belum diset.");
    return key;
  }

  private getJwks() {
    if (!this.jwks) {
      const jwksUrl = new URL(`${this.getSupabaseUrl()}/auth/v1/.well-known/jwks.json`);
      this.jwks = createRemoteJWKSet(jwksUrl);
    }
    return this.jwks;
  }

  async verifyAccessToken(token: string, customJwks?: Parameters<typeof jwtVerify>[1]): Promise<JWTPayload> {
    const issuer = `${this.getSupabaseUrl()}/auth/v1`;
    try {
      const { payload } = await jwtVerify(token, customJwks ?? this.getJwks(), {
        issuer,
        audience: "authenticated",
      });
      if (!payload.sub) {
        throw new UnauthorizedException("Token tidak memiliki subject.");
      }
      return payload;
    } catch {
      throw new UnauthorizedException("Access token tidak valid atau sudah kedaluwarsa.");
    }
  }

  async loginWithPassword(
    username: string,
    password: string,
    userAgent?: string,
  ): Promise<{ sessionId: string; user: AuthMeDto }> {
    const normalizedUsername = username.trim().toLowerCase();
    const identity = await this.prisma.authIdentity.findFirst({
      where: {
        username: { equals: normalizedUsername, mode: "insensitive" },
        isActive: true,
      },
    });

    if (!identity) {
      this.logger.warn("Percobaan login gagal (username tidak ditemukan/nonaktif).");
      throw new UnauthorizedException("Username atau password salah.");
    }

    const email = identity.email;
    const res = await fetch(`${this.getSupabaseUrl()}/auth/v1/token?grant_type=password`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        apikey: this.getSupabaseAnonKey(),
      },
      body: JSON.stringify({ email, password }),
    });

    if (!res.ok) {
      this.logger.warn("Percobaan login gagal (kredensial ditolak).");
      throw new UnauthorizedException("Username atau password salah.");
    }

    const data = (await res.json()) as SupabaseTokenResponse;
    const rawSessionId = generateOpaqueSessionId();
    const sessionIdHash = hashSessionId(rawSessionId);
    const now = Date.now();
    const tokenExpiresAt = new Date(now + data.expires_in * 1000);
    const expiresAt = new Date(now + SESSION_TTL_MS);

    await this.prisma.authSession.create({
      data: {
        sessionIdHash,
        supabaseUserId: data.user.id,
        email: data.user.email ?? email,
        accessTokenEnc: encryptToken(data.access_token),
        refreshTokenEnc: encryptToken(data.refresh_token),
        tokenExpiresAt,
        expiresAt,
        userAgent: userAgent?.slice(0, 255) ?? null,
      },
    });

    this.logger.log(`Sesi baru dibuat untuk user ${data.user.id}`);
    return {
      sessionId: rawSessionId,
      user: {
        userId: data.user.id,
        email: data.user.email ?? email,
        sessionExpiresAt: expiresAt.toISOString(),
      },
    };
  }

  async getActiveSession(rawSessionId: string) {
    const sessionIdHash = hashSessionId(rawSessionId);
    const session = await this.prisma.authSession.findUnique({ where: { sessionIdHash } });
    if (!session || session.revokedAt || session.expiresAt.getTime() <= Date.now()) {
      throw new UnauthorizedException("Sesi tidak valid atau telah dicabut.");
    }
    return session;
  }

  async ensureFreshAccessToken(rawSessionId: string): Promise<{ accessToken: string; user: AuthMeDto }> {
    const session = await this.getActiveSession(rawSessionId);
    if (session.tokenExpiresAt.getTime() - Date.now() > REFRESH_BUFFER_MS) {
      return {
        accessToken: decryptToken(session.accessTokenEnc),
        user: {
          userId: session.supabaseUserId,
          email: session.email,
          sessionExpiresAt: session.expiresAt.toISOString(),
        },
      };
    }

    const refreshed = await this.refreshSessionWithLock(rawSessionId);
    return {
      accessToken: refreshed.accessToken,
      user: {
        userId: session.supabaseUserId,
        email: session.email,
        sessionExpiresAt: session.expiresAt.toISOString(),
      },
    };
  }

  async refreshSessionWithLock(rawSessionId: string): Promise<{ accessToken: string; tokenExpiresAt: Date }> {
    const key = hashSessionId(rawSessionId);
    const existing = this.refreshInFlight.get(key);
    if (existing) {
      return existing;
    }

    const task = (async () => {
      const session = await this.getActiveSession(rawSessionId);
      const currentRefreshToken = decryptToken(session.refreshTokenEnc);
      const res = await fetch(`${this.getSupabaseUrl()}/auth/v1/token?grant_type=refresh_token`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          apikey: this.getSupabaseAnonKey(),
        },
        body: JSON.stringify({ refresh_token: currentRefreshToken }),
      });

      if (!res.ok) {
        await this.prisma.authSession.update({
          where: { id: session.id },
          data: { revokedAt: new Date() },
        });
        throw new UnauthorizedException("Gagal memperbarui sesi. Silakan login kembali.");
      }

      const data = (await res.json()) as SupabaseTokenResponse;
      const tokenExpiresAt = new Date(Date.now() + data.expires_in * 1000);
      await this.prisma.authSession.update({
        where: { id: session.id },
        data: {
          accessTokenEnc: encryptToken(data.access_token),
          refreshTokenEnc: encryptToken(data.refresh_token),
          tokenExpiresAt,
        },
      });
      return { accessToken: data.access_token, tokenExpiresAt };
    })().finally(() => {
      this.refreshInFlight.delete(key);
    });

    this.refreshInFlight.set(key, task);
    return task;
  }

  async logout(rawSessionId: string): Promise<void> {
    const sessionIdHash = hashSessionId(rawSessionId);
    const session = await this.prisma.authSession.findUnique({ where: { sessionIdHash } });
    if (!session) return;

    if (!session.revokedAt) {
      try {
        const accessToken = decryptToken(session.accessTokenEnc);
        await fetch(`${this.getSupabaseUrl()}/auth/v1/logout`, {
          method: "POST",
          headers: {
            apikey: this.getSupabaseAnonKey(),
            Authorization: `Bearer ${accessToken}`,
          },
        });
      } catch {
        this.logger.warn("Gagal memanggil Supabase logout; sesi lokal tetap dicabut.");
      }

      await this.prisma.authSession.update({
        where: { id: session.id },
        data: { revokedAt: new Date() },
      });
      this.logger.log(`Sesi dicabut untuk user ${session.supabaseUserId}`);
    }
  }
}
