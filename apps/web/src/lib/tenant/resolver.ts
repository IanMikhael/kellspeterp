export interface ResolvedTenant {
  id: string;
  slug: string;
  name: string;
  status: string;
}

const API_BASE = process.env.API_INTERNAL_URL || "http://localhost:3001";

export function normalizeHost(rawHost: string | null | undefined): string {
  if (!rawHost) return "";
  return rawHost.trim().toLowerCase().replace(/:\d+$/, "").replace(/\.$/, "");
}

export async function resolveTenantByHost(rawHost: string): Promise<ResolvedTenant | null> {
  const host = normalizeHost(rawHost);
  if (!host || host === "localhost" || host === "127.0.0.1") {
    return null;
  }

  const res = await fetch(
    `${API_BASE}/v1/tenant/resolve?host=${encodeURIComponent(host)}`,
    { cache: "no-store" },
  );

  if (!res.ok) {
    return null;
  }

  return (await res.json()) as ResolvedTenant;
}
