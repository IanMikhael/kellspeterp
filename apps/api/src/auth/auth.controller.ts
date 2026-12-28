import { Body, Controller, Get, Headers, Post, Req, UseGuards } from "@nestjs/common";
import { Throttle } from "@nestjs/throttler";
import type { Request } from "express";
import { JwtAuthGuard } from "./auth.guard";
import { AuthService } from "./auth.service";
import { LoginDto, type AuthMeDto } from "./dto/auth.dto";

@Controller("v1/auth")
export class AuthController {
  constructor(private readonly authService: AuthService) {}

  @Post("login")
  @Throttle({ default: { limit: 5, ttl: 60_000 } })
  async login(@Body() dto: LoginDto, @Headers("user-agent") userAgent?: string) {
    return this.authService.loginWithPassword(dto.username, dto.password, userAgent);
  }

  @Post("refresh")
  @Throttle({ default: { limit: 10, ttl: 60_000 } })
  async refresh(@Headers("x-kells-session-id") sessionId?: string) {
    if (!sessionId) {
      return { refreshed: false };
    }
    const result = await this.authService.refreshSessionWithLock(sessionId);
    return { refreshed: true, tokenExpiresAt: result.tokenExpiresAt.toISOString() };
  }

  @Post("logout")
  async logout(@Headers("x-kells-session-id") sessionId?: string) {
    if (sessionId) {
      await this.authService.logout(sessionId);
    }
    return { loggedOut: true };
  }

  @Get("me")
  @UseGuards(JwtAuthGuard)
  getMe(@Req() req: Request & { user: AuthMeDto }): AuthMeDto {
    return req.user;
  }
}
