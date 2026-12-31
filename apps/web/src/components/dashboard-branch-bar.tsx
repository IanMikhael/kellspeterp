"use client";

import { useState } from "react";
import type { EffectiveBranch } from "@/lib/authorization/permissions";
import { BranchSelector } from "./branch-selector";

interface DashboardBranchBarProps {
  branches: EffectiveBranch[];
}

export function DashboardBranchBar({ branches }: DashboardBranchBarProps) {
  const [selectedBranchId, setSelectedBranchId] = useState<string>(
    branches[0]?.id ?? "",
  );

  return (
    <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-slate-200 bg-white px-4 py-2.5 shadow-sm">
      <div className="text-xs font-medium text-slate-500">
        Konteks Cabang Aktif
      </div>
      <BranchSelector
        branches={branches}
        selectedBranchId={selectedBranchId}
        onChange={setSelectedBranchId}
      />
    </div>
  );
}
