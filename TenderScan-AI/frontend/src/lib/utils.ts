import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";
import type { TenderAnalysisResponse } from "@/types/tender";

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

export function exportTenderToCSV(tender: TenderAnalysisResponse) {
  const headers = [
    "Requirement",
    "Obligation",
    "Category",
    "Priority",
    "Page",
    "Keyword",
    "Status",
    "Supporting Quote",
    "Notes",
  ];
  const rows = tender.requirements.map((req) => [
    `"${req.requirement.replace(/"/g, '""')}"`,
    req.obligation_type,
    req.category,
    req.priority,
    req.page_number,
    req.keyword,
    req.status,
    `"${(req.supporting_quote || "").replace(/"/g, '""')}"`,
    `"${(req.notes || "").replace(/"/g, '""')}"`,
  ]);

  const csvContent = [headers.join(","), ...rows.map((r) => r.join(","))].join("\n");
  const blob = new Blob([csvContent], { type: "text/csv;charset=utf-8;" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = `Compliance_Matrix_${tender.filename.replace(/\.pdf$/i, "")}.csv`;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}
