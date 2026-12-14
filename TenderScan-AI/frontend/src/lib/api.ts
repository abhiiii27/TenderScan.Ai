import { auth } from "@/lib/firebase";
import type {
  BidReadinessReport,
  ChatResponse,
  CompanyDocument,
  CompanyProfile,
  RequirementItem,
  TenderAnalysisResponse,
  TenderSummaryItem,
} from "@/types/tender";

const API_BASE = process.env.NEXT_PUBLIC_API_URL || "http://localhost:8000";

async function authHeaders(): Promise<HeadersInit> {
  const headers: Record<string, string> = {};
  if (auth?.currentUser) {
    const token = await auth.currentUser.getIdToken();
    headers["Authorization"] = `Bearer ${token}`;
  }
  return headers;
}

async function handleResponse<T>(res: Response): Promise<T> {
  if (!res.ok) {
    let detail = `Request failed (${res.status})`;
    try {
      const data = await res.json();
      if (data?.detail) detail = typeof data.detail === "string" ? data.detail : JSON.stringify(data.detail);
    } catch {
      // ignore non-json error body
    }
    throw new Error(detail);
  }
  if (res.status === 204) return undefined as T;
  return res.json() as Promise<T>;
}

async function apiFetch(input: string, init?: RequestInit): Promise<Response> {
  try {
    return await fetch(input, init);
  } catch {
    throw new Error(
      "Unable to reach the TenderScan backend server. Please verify the API is running."
    );
  }
}

export async function analyzeTenderPdf(file: File): Promise<TenderAnalysisResponse> {
  const form = new FormData();
  form.append("file", file);
  const res = await apiFetch(`${API_BASE}/api/v1/tenders/analyze`, {
    method: "POST",
    headers: await authHeaders(),
    body: form,
  });
  return handleResponse<TenderAnalysisResponse>(res);
}

export async function listTenders(): Promise<TenderSummaryItem[]> {
  const res = await fetch(`${API_BASE}/api/v1/tenders`, {
    headers: await authHeaders(),
  });
  return handleResponse<TenderSummaryItem[]>(res);
}

export async function getTender(id: string): Promise<TenderAnalysisResponse> {
  const res = await fetch(`${API_BASE}/api/v1/tenders/${id}`, {
    headers: await authHeaders(),
  });
  return handleResponse<TenderAnalysisResponse>(res);
}

export async function updateRequirement(
  tenderId: string,
  reqId: string,
  updates: Partial<Pick<RequirementItem, "status" | "category" | "obligation_type" | "priority" | "requirement" | "notes">>
): Promise<RequirementItem> {
  const res = await fetch(`${API_BASE}/api/v1/tenders/${tenderId}/requirements/${reqId}`, {
    method: "PATCH",
    headers: {
      ...(await authHeaders()),
      "Content-Type": "application/json",
    },
    body: JSON.stringify(updates),
  });
  return handleResponse<RequirementItem>(res);
}

export async function deleteRequirement(tenderId: string, reqId: string): Promise<void> {
  const res = await fetch(`${API_BASE}/api/v1/tenders/${tenderId}/requirements/${reqId}`, {
    method: "DELETE",
    headers: await authHeaders(),
  });
  return handleResponse<void>(res);
}

export async function askTenderAssistant(tenderId: string, question: string): Promise<ChatResponse> {
  const res = await fetch(`${API_BASE}/api/v1/tenders/${tenderId}/chat`, {
    method: "POST",
    headers: {
      ...(await authHeaders()),
      "Content-Type": "application/json",
    },
    body: JSON.stringify({ question }),
  });
  return handleResponse<ChatResponse>(res);
}

export async function downloadReadinessPdf(tenderId: string, filename: string): Promise<void> {
  const res = await fetch(`${API_BASE}/api/v1/tenders/${tenderId}/report/pdf`, {
    headers: await authHeaders(),
  });
  if (!res.ok) {
    throw new Error(`Failed to generate PDF report (${res.status})`);
  }
  const blob = await res.blob();
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `Bid_Readiness_${filename.replace(/\.pdf$/i, "")}.pdf`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

export async function getCompanyProfile(): Promise<CompanyProfile | null> {
  const res = await fetch(`${API_BASE}/api/v1/company/profile`, {
    headers: await authHeaders(),
  });
  return handleResponse<CompanyProfile | null>(res);
}

export async function upsertCompanyProfile(payload: {
  company_name: string;
  registration_number?: string;
  years_in_operation: number;
  annual_turnover_usd: number;
  certifications: string[];
  capabilities_summary: string;
  past_projects_summary: string;
}): Promise<CompanyProfile> {
  const res = await fetch(`${API_BASE}/api/v1/company/profile`, {
    method: "PUT",
    headers: {
      ...(await authHeaders()),
      "Content-Type": "application/json",
    },
    body: JSON.stringify(payload),
  });
  return handleResponse<CompanyProfile>(res);
}

export async function uploadCompanyDocument(
  docType: string,
  file: File,
  summaryText = ""
): Promise<CompanyDocument> {
  const form = new FormData();
  form.append("doc_type", docType);
  form.append("summary_text", summaryText);
  form.append("file", file);
  const res = await fetch(`${API_BASE}/api/v1/company/documents`, {
    method: "POST",
    headers: await authHeaders(),
    body: form,
  });
  return handleResponse<CompanyDocument>(res);
}

export async function deleteCompanyDocument(docId: string): Promise<void> {
  const res = await fetch(`${API_BASE}/api/v1/company/documents/${docId}`, {
    method: "DELETE",
    headers: await authHeaders(),
  });
  return handleResponse<void>(res);
}

export async function runEligibilityCheck(tenderId: string): Promise<BidReadinessReport> {
  const res = await fetch(`${API_BASE}/api/v1/tenders/${tenderId}/eligibility`, {
    method: "POST",
    headers: await authHeaders(),
  });
  return handleResponse<BidReadinessReport>(res);
}
