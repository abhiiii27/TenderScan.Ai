export type Category =
  | "Technical"
  | "Financial"
  | "Legal"
  | "Eligibility"
  | "Administrative"
  | "Other";

export type ObligationType = "Mandatory" | "Optional" | "Conditional";
export type Priority = "High" | "Medium" | "Low";
export type RequirementStatus = "pending" | "compliant" | "exception" | "clarify";

export interface TenderMetadata {
  tender_title: string;
  issuing_authority?: string | null;
  emd_amount?: string | null;
  minimum_turnover?: string | null;
  experience_required?: string | null;
  submission_deadline?: string | null;
  validity_period?: string | null;
}

export interface RiskItem {
  title: string;
  severity: Priority;
  page_number: number;
  supporting_quote: string;
  mitigation: string;
}

export interface RequirementItem {
  id: string;
  requirement: string;
  category: Category;
  obligation_type: ObligationType;
  priority: Priority;
  status: RequirementStatus;
  page_number: number;
  keyword: string;
  supporting_quote: string;
  reasoning?: string | null;
  notes?: string | null;
}

export interface TenderAnalysisResponse {
  id: string;
  filename: string;
  page_count: number;
  ocr_pages_count: number;
  warnings: string[];
  metadata: TenderMetadata;
  risks: RiskItem[];
  required_documents: string[];
  requirements: RequirementItem[];
  created_at: string;
}

export interface TenderSummaryItem {
  id: string;
  filename: string;
  page_count: number;
  total_requirements: number;
  created_at: string;
}

export interface CompanyDocument {
  id: string;
  doc_type: string;
  filename: string;
  summary_text: string;
  verified: boolean;
  uploaded_at: string;
}

export interface CompanyProfile {
  id: string;
  company_name: string;
  registration_number?: string | null;
  years_in_operation: number;
  annual_turnover_usd: number;
  certifications: string[];
  capabilities_summary: string;
  past_projects_summary: string;
  documents: CompanyDocument[];
  updated_at: string;
}

export interface EligibilityItem {
  requirement_id: string;
  requirement: string;
  category: string;
  obligation_type: string;
  page_number: number;
  verdict: "PASS" | "FAIL" | "NEEDS_VERIFICATION";
  evidence: string;
  gap: string;
}

export interface MissingDocumentItem {
  document_name: string;
  status: "PRESENT" | "MISSING" | "NEEDS_VERIFICATION";
  matched_company_doc?: string | null;
}

export interface BidReadinessReport {
  id: string;
  tender_id: string;
  tender_filename: string;
  readiness_score: number;
  overall_verdict: "READY" | "CONDITIONAL" | "NOT_READY";
  pass_count: number;
  fail_count: number;
  needs_verification_count: number;
  items: EligibilityItem[];
  missing_documents: MissingDocumentItem[];
  summary: string;
  created_at: string;
}

export interface ChatCitation {
  page_number: number;
  quote: string;
}

export interface ChatResponse {
  answer: string;
  citations: ChatCitation[];
}
