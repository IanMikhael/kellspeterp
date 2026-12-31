"use client";

import type { EffectiveBranch } from "@/lib/authorization/permissions";

interface BranchSelectorProps {
  branches: EffectiveBranch[];
  selectedBranchId: string;
  onChange: (branchId: string) => void;
}

export function BranchSelector({
  branches,
  selectedBranchId,
  onChange,
}: BranchSelectorProps) {
  if (branches.length === 0) {
    return (
      <span className="inline-flex items-center rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-medium text-slate-500">
        Tidak ada cabang aktif
      </span>
    );
  }

  return (
    <label className="inline-flex items-center gap-2 text-sm text-slate-700">
      <span className="font-medium">Cabang:</span>
      <select
        value={selectedBranchId}
        onChange={(e) => onChange(e.target.value)}
        className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm text-slate-900 shadow-sm focus:border-teal-600 focus:outline-none focus:ring-1 focus:ring-teal-600"
      >
        {branches.map((branch) => (
          <option key={branch.id} value={branch.id}>
            {branch.code} — {branch.name}
          </option>
        ))}
      </select>
    </label>
  );
}
