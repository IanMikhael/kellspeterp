import { generateKeyPairSync } from "node:crypto";
import { UnauthorizedException } from "@nestjs/common";
import { createLocalJWKSet, exportJWK, SignJWT } from "jose";
import { AuthService } from "./auth.service";
import { decryptToken, encryptToken, hashSessionId } from "./crypto.util";

describe("Auth crypto & JWT verification", () => {
  const TEST_KEY_HEX = "0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef";
  const TEST_SUPABASE_URL = "https://test-project.supabase.co";
  const ISSUER = `${TEST_SUPABASE_URL}/auth/v1`;

  let privateKey: ReturnType<typeof generateKeyPairSync>["privateKey"];
  let localJwks: ReturnType<typeof createLocalJWKSet>;
  let wrongJwks: ReturnType<typeof createLocalJWKSet>;
  let authService: AuthService;

  beforeAll(async () => {
    process.env.SESSION_ENCRYPTION_KEY = TEST_KEY_HEX;
    process.env.SUPABASE_URL = TEST_SUPABASE_URL;

    const pair = generateKeyPairSync("rsa", { modulusLength: 2048 });
    privateKey = pair.privateKey;
    const pubJwk = await exportJWK(pair.publicKey);
    pubJwk.alg = "RS256";
    pubJwk.use = "sig";
    pubJwk.kid = "test-key-1";
    localJwks = createLocalJWKSet({ keys: [pubJwk] });

    const wrongPair = generateKeyPairSync("rsa", { modulusLength: 2048 });
    const wrongJwk = await exportJWK(wrongPair.publicKey);
    wrongJwk.alg = "RS256";
    wrongJwk.use = "sig";
    wrongJwk.kid = "wrong-key-1";
    wrongJwks = createLocalJWKSet({ keys: [wrongJwk] });

    authService = new AuthService({} as never);
  });

  it("mengenkripsi dan mendekripsi token dengan nonce unik (AES-256-GCM)", () => {
    const secret = "eyJhbGciOiJIUzI1NiJ9.payload.sig";
    const enc1 = encryptToken(secret);
    const enc2 = encryptToken(secret);
    expect(enc1).not.toEqual(enc2);
    expect(decryptToken(enc1)).toEqual(secret);
    expect(decryptToken(enc2)).toEqual(secret);
  });

  it("menolak payload terenkripsi yang dimodifikasi (auth tag gagal)", () => {
    const enc = encryptToken("rahasia-token");
    const parts = enc.split(".");
    const ct = Buffer.from(parts[2], "base64url"); ct[0] ^= 0xff; parts[2] = ct.toString("base64url");
    expect(() => decryptToken(parts.join("."))).toThrow();
  });

  it("menghasilkan hash SHA-256 deterministik 64 hex untuk session ID", () => {
    const h1 = hashSessionId("sid-123");
    const h2 = hashSessionId("sid-123");
    expect(h1).toEqual(h2);
    expect(h1).toHaveLength(64);
  });

  it("menerima JWT valid dari issuer dan audience yang sesuai", async () => {
    const jwt = await new SignJWT({ email: "owner@kells-dev.test" })
      .setProtectedHeader({ alg: "RS256", kid: "test-key-1" })
      .setSubject("11111111-1111-1111-1111-111111111111")
      .setIssuer(ISSUER)
      .setAudience("authenticated")
      .setIssuedAt()
      .setExpirationTime("5m")
      .sign(privateKey);

    const payload = await authService.verifyAccessToken(jwt, localJwks);
    expect(payload.sub).toBe("11111111-1111-1111-1111-111111111111");
  });

  it("menolak JWT dengan signature tidak valid", async () => {
    const jwt = await new SignJWT({ email: "owner@kells-dev.test" })
      .setProtectedHeader({ alg: "RS256", kid: "wrong-key-1" })
      .setSubject("11111111-1111-1111-1111-111111111111")
      .setIssuer(ISSUER)
      .setAudience("authenticated")
      .setIssuedAt()
      .setExpirationTime("5m")
      .sign(privateKey);

    await expect(authService.verifyAccessToken(jwt, wrongJwks)).rejects.toThrow(UnauthorizedException);
  });

  it("menolak JWT yang sudah kedaluwarsa", async () => {
    const jwt = await new SignJWT({ email: "owner@kells-dev.test" })
      .setProtectedHeader({ alg: "RS256", kid: "test-key-1" })
      .setSubject("11111111-1111-1111-1111-111111111111")
      .setIssuer(ISSUER)
      .setAudience("authenticated")
      .setIssuedAt(Math.floor(Date.now() / 1000) - 600)
      .setExpirationTime(Math.floor(Date.now() / 1000) - 60)
      .sign(privateKey);

    await expect(authService.verifyAccessToken(jwt, localJwks)).rejects.toThrow(UnauthorizedException);
  });

  it("menolak JWT dari issuer/project lain", async () => {
    const jwt = await new SignJWT({ email: "owner@kells-dev.test" })
      .setProtectedHeader({ alg: "RS256", kid: "test-key-1" })
      .setSubject("11111111-1111-1111-1111-111111111111")
      .setIssuer("https://evil-project.supabase.co/auth/v1")
      .setAudience("authenticated")
      .setIssuedAt()
      .setExpirationTime("5m")
      .sign(privateKey);

    await expect(authService.verifyAccessToken(jwt, localJwks)).rejects.toThrow(UnauthorizedException);
  });
});
