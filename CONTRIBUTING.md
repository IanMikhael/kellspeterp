# Panduan Kontribusi — KELLS Pet ERP

## 1. Git Workflow
1. Branch utama yang stabil adalah `main`.
2. Buat branch baru dari `main` untuk setiap tiket: `feat/`, `fix/`, `docs/`, atau `chore/`.
3. Pastikan `pnpm typecheck`, `pnpm lint`, dan `pnpm build` lulus sebelum commit.

## 2. Conventional Commits
Gunakan format `<type>(<scope>): <ringkasan singkat>`, contoh:
- `docs(K02.04): standardize README, env examples, and dev guides`
- `chore(K02.03): scaffold pnpm turborepo monorepo`

## 3. Coding Standards
- **TypeScript strict mode** wajib aktif di seluruh workspace.
- Ikuti aturan `.editorconfig` (2 spasi, UTF-8, LF) dan `.prettierrc`.
- **Dilarang** meng-commit file `.env`, credential, token, `node_modules`, atau build artifacts.
