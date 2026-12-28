import { IsString, Matches, MinLength } from "class-validator";

export class LoginDto {
  @IsString({ message: "Username wajib diisi." })
  @MinLength(3, { message: "Username minimal 3 karakter." })
  @Matches(/^[a-zA-Z0-9._-]+$/, { message: "Format username tidak valid." })
  username!: string;

  @IsString({ message: "Password wajib diisi." })
  @MinLength(6, { message: "Password minimal 6 karakter." })
  password!: string;
}

export interface AuthMeDto {
  userId: string;
  email: string;
  sessionExpiresAt: string;
}
