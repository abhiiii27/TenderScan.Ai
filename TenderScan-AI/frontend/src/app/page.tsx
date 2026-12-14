"use client";

import React from "react";
import {
  AlertCircle,
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  Download,
  FileText,
  History,
  Search,
  Upload,
  X,
} from "lucide-react";
import { ComplianceMatrix } from "@/components/ComplianceMatrix";
import { EligibilityPanel } from "@/components/EligibilityPanel";
import { RequirementDrawer } from "@/components/RequirementDrawer";
import { SummaryDashboard } from "@/components/SummaryDashboard";
import { TenderAssistant } from "@/components/TenderAssistant";
import { Button, Card } from "@/components/ui/primitives";
import {
  analyzeTenderPdf,
  deleteRequirement,
  downloadReadinessPdf,
  getTender,
  listTenders,
  updateRequirement,
} from "@/lib/api";
import { cn, exportTenderToCSV } from "@/lib/utils";
import type {
  RequirementItem,
  RequirementStatus,
  TenderAnalysisResponse,
  TenderSummaryItem,
} from "@/types/tender";

type ActiveTab = "matrix" | "eligibility" | "risks" | "assistant";

export default function HomePage() {
  const [file, setFile] = React.useState<File | null>(null);
  const [isDragging, setIsDragging] = React.useState(false);
  const fileInputRef = React.useRef<HTMLInputElement>(null);

  const [tender, setTender] = React.useState<TenderAnalysisResponse | null>(null);
  const [history, setHistory] = React.useState<TenderSummaryItem[]>([]);
  const [activeTab, setActiveTab] = React.useState<ActiveTab>("matrix");
  const [selectedReq, setSelectedReq] = React.useState<RequirementItem | null>(null);
  const [loading, setLoading] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);

  const refreshHistory = React.useCallback(async () => {
    try {
      const items = await listTenders();
      setHistory(items);
    } catch {
      // Backend might be starting up
    }
  }, []);

  React.useEffect(() => {
    refreshHistory();
  }, [refreshHistory]);

  const selectPdfFile = (picked: File | undefined) => {
    if (!picked) return;
    if (!picked.name.toLowerCase().endsWith(".pdf")) {
      setError("Please select a valid PDF document.");
      return;
    }
    setFile(picked);
    setError(null);
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    selectPdfFile(e.target.files?.[0]);
  };

  const handleDrop = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setIsDragging(false);
    selectPdfFile(e.dataTransfer.files?.[0]);
  };

  const clearSelectedFile = () => {
    setFile(null);
    setError(null);
    if (fileInputRef.current) fileInputRef.current.value = "";
  };

  const handleAnalyze = async () => {
    if (!file) return;
    setLoading(true);
    setError(null);
    try {
      const res = await analyzeTenderPdf(file);
      setTender(res);
      setActiveTab("matrix");
      refreshHistory();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to analyze PDF.");
    } finally {
      setLoading(false);
    }
  };

  const handleLoadTender = async (id: string) => {
    setLoading(true);
    setError(null);
    try {
      const res = await getTender(id);
      setTender(res);
      setActiveTab("matrix");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load tender.");
    } finally {
      setLoading(false);
    }
  };

  const handleUpdateReq = async (
    reqId: string,
    updates: Partial<Pick<RequirementItem, "status" | "notes" | "requirement">>
  ) => {
    if (!tender) return;
    setTender({
      ...tender,
      requirements: tender.requirements.map((r) => (r.id === reqId ? { ...r, ...updates } : r)),
    });
    if (selectedReq?.id === reqId) {
      setSelectedReq({ ...selectedReq, ...updates });
    }
    try {
      await updateRequirement(tender.id, reqId, updates);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to save update.");
    }
  };

  const handleDeleteReq = async (reqId: string) => {
    if (!tender) return;
    setTender({
      ...tender,
      requirements: tender.requirements.filter((r) => r.id !== reqId),
    });
    try {
      await deleteRequirement(tender.id, reqId);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to delete requirement.");
    }
  };

  if (!tender) {
    return (
      <div className="max-w-4xl mx-auto">
        <div className="text-center mb-12">
          <h1 className="text-4xl sm:text-6xl font-extrabold tracking-tight mb-6 bg-gradient-to-b from-slate-950 to-slate-600 dark:from-white dark:to-slate-400 bg-clip-text text-transparent leading-[1.1]">
            Turn Tenders into Teamsheets.
          </h1>
          <p className="text-base sm:text-lg text-slate-500 dark:text-slate-400 max-w-2xl mx-auto leading-relaxed mb-8">
            TenderScan.ai simplifies the procurement process by automatically identifying and categorizing mandatory, conditional, and optional requirements from your complex tender documents.
          </p>

          <div className="flex flex-wrap justify-center gap-4 mb-10">
            {[
              { step: 1, text: "Upload Tender PDF" },
              { step: 2, text: "AI Requirement Scan" },
              { step: 3, text: "Export Compliance Matrix" },
            ].map((s) => (
              <div
                key={s.step}
                className="flex items-center gap-3 bg-white dark:bg-slate-900 border border-slate-100 dark:border-slate-800 px-4 py-2 rounded-2xl shadow-sm"
              >
                <span className="w-6 h-6 bg-slate-900 dark:bg-white text-white dark:text-slate-900 text-[10px] font-bold rounded-full flex items-center justify-center">
                  {s.step}
                </span>
                <span className="text-sm font-semibold text-slate-600 dark:text-slate-300">{s.text}</span>
              </div>
            ))}
          </div>
        </div>

        <div className="bg-white dark:bg-slate-900 p-2 rounded-[32px] border border-slate-200 dark:border-slate-800 shadow-sm">
          <div
            onDragOver={(e) => {
              e.preventDefault();
              setIsDragging(true);
            }}
            onDragLeave={() => setIsDragging(false)}
            onDrop={handleDrop}
            className={cn(
              "p-8 sm:p-10 border-2 border-dashed rounded-[26px] transition-colors cursor-pointer relative bg-slate-50/40 dark:bg-slate-950/30",
              isDragging
                ? "border-slate-900 dark:border-white bg-slate-100/60"
                : "border-slate-200 dark:border-slate-800 hover:border-slate-300 dark:hover:border-slate-600"
            )}
          >
            <input
              ref={fileInputRef}
              type="file"
              accept=".pdf"
              onChange={handleFileChange}
              className="absolute inset-0 opacity-0 cursor-pointer z-10"
            />
            <div className="flex flex-col items-center">
              <div className="w-16 h-16 bg-white dark:bg-slate-800 border border-slate-200/80 dark:border-slate-700 rounded-2xl shadow-xs flex items-center justify-center mb-5">
                <Upload className="text-slate-500 w-7 h-7" />
              </div>
              {file ? (
                <div className="flex flex-col items-center gap-2 relative z-20">
                  <div className="flex items-center gap-2 text-emerald-600 font-bold bg-emerald-50 dark:bg-emerald-950/40 px-4 py-2 rounded-full border border-emerald-100 dark:border-emerald-900">
                    <CheckCircle2 className="w-5 h-5" />
                    <span>{file.name}</span>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.preventDefault();
                        clearSelectedFile();
                      }}
                      aria-label="Remove selected file"
                      className="ml-1 rounded-full p-0.5 hover:bg-emerald-100 dark:hover:bg-emerald-900 cursor-pointer"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </div>
                  <span className="text-[10px] text-slate-400 font-mono">
                    {(file.size / 1024 / 1024).toFixed(2)} MB
                  </span>
                </div>
              ) : (
                <div className="text-center">
                  <h3 className="text-xl font-bold mb-2">Drop your Tender PDF here</h3>
                  <p className="text-sm text-slate-400 font-medium">
                    Automatic extraction of all &lsquo;shall&rsquo;, &lsquo;must&rsquo; &amp; conditional requirements
                  </p>
                </div>
              )}
            </div>
          </div>

          <div className="p-6 sm:p-8 border-t border-slate-100 dark:border-slate-800">
            <button
              type="button"
              onClick={handleAnalyze}
              disabled={!file || loading}
              className="w-full bg-[#0F172A] dark:bg-white text-white dark:text-slate-900 px-8 py-4 rounded-2xl font-bold hover:bg-slate-800 dark:hover:bg-slate-200 disabled:bg-slate-200 disabled:text-slate-400 dark:disabled:bg-slate-800 dark:disabled:text-slate-500 disabled:cursor-not-allowed transition-colors flex items-center justify-center gap-3 text-base cursor-pointer shadow-xs"
            >
              {loading ? (
                <>
                  <div className="w-5 h-5 border-2 border-white/30 border-t-white dark:border-slate-900/30 dark:border-t-slate-900 rounded-full animate-spin" />
                  AI Extraction in Progress...
                </>
              ) : (
                <>
                  Initialize Deep Scan
                  <ArrowRight className="w-5 h-5" />
                </>
              )}
            </button>
          </div>

          {error && (
            <div className="m-4 p-4 bg-red-50 dark:bg-rose-950/40 text-red-600 dark:text-rose-300 rounded-2xl flex items-center gap-3 justify-center text-sm font-semibold border border-red-100 dark:border-rose-900/50">
              <AlertCircle className="w-5 h-5 shrink-0" />
              <span>{error}</span>
            </div>
          )}
        </div>

        <div className="mt-16 grid grid-cols-1 md:grid-cols-3 gap-10">
          {[
            {
              icon: FileText,
              title: "Precision Parser",
              desc: "Page-aware PDF processing preserves page numbers and verbatim evidence quotes.",
            },
            {
              icon: Search,
              title: "Category Logic",
              desc: "Automated sorting into Technical, Legal, Financial, and Eligibility workstreams.",
            },
            {
              icon: Download,
              title: "Bid Readiness & Export",
              desc: "Match against Company Profile and export CSV matrices or PDF readiness reports.",
            },
          ].map((item, i) => (
            <div key={i} className="group cursor-default">
              <div className="w-12 h-12 bg-white dark:bg-slate-900 shadow-sm border border-slate-200 dark:border-slate-800 rounded-2xl flex items-center justify-center mb-5 group-hover:bg-slate-950 group-hover:text-white dark:group-hover:bg-white dark:group-hover:text-slate-900 transition-all">
                <item.icon className="w-6 h-6" />
              </div>
              <h4 className="font-bold text-slate-900 dark:text-white mb-2 text-base">{item.title}</h4>
              <p className="text-sm text-slate-500 dark:text-slate-400 leading-relaxed font-medium">{item.desc}</p>
            </div>
          ))}
        </div>

        {history.length > 0 && (
          <Card className="mt-14 p-6 sm:p-8">
            <div className="flex items-center justify-between mb-4">
              <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-widest text-slate-400">
                <History className="w-4 h-4" />
                <span>Recent Scan History ({history.length})</span>
              </div>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {history.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => handleLoadTender(item.id)}
                  className="bg-slate-50/70 dark:bg-slate-800/40 hover:bg-white dark:hover:bg-slate-800 border border-slate-100 dark:border-slate-800 hover:border-slate-300 p-4 rounded-2xl text-left transition-all flex items-center justify-between gap-3 cursor-pointer"
                >
                  <div className="min-w-0">
                    <h4 className="font-bold text-sm text-slate-900 dark:text-white truncate">
                      {item.filename}
                    </h4>
                    <p className="text-xs text-slate-400 font-mono mt-0.5">
                      {item.page_count} pages · {new Date(item.created_at).toLocaleDateString()}
                    </p>
                  </div>
                  <span className="shrink-0 text-[10px] bg-slate-900 dark:bg-white text-white dark:text-black px-2.5 py-1 rounded-full font-bold">
                    {item.total_requirements} REQS
                  </span>
                </button>
              ))}
            </div>
          </Card>
        )}
      </div>
    );
  }

  return (
    <div className="space-y-8">
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
        <div className="min-w-0">
          <div className="flex items-center gap-2 text-xs font-bold text-slate-400 mb-2 font-mono uppercase tracking-widest">
            <FileText className="w-3.5 h-3.5 shrink-0" />
            <span className="truncate">{tender.filename}</span>
          </div>
          <h2 className="text-2xl sm:text-4xl font-extrabold tracking-tight text-slate-900 dark:text-white leading-tight">
            {tender.metadata.tender_title || "Compliance Matrix"}
          </h2>
        </div>

        <div className="flex flex-wrap items-center gap-3 shrink-0">
          <button
            type="button"
            onClick={() => setTender(null)}
            className="text-xs font-bold text-slate-500 hover:text-black dark:hover:text-white px-4 py-2 transition-colors uppercase tracking-widest cursor-pointer"
          >
            New Scan
          </button>
          <Button variant="outline" size="sm" onClick={() => exportTenderToCSV(tender)}>
            <Download className="w-4 h-4" />
            Export CSV
          </Button>
          <Button size="sm" onClick={() => downloadReadinessPdf(tender.id, tender.filename)}>
            <Download className="w-4 h-4" />
            PDF Report
          </Button>
        </div>
      </div>

      {tender.warnings.length > 0 && (
        <div className="p-4 rounded-2xl bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-900/50 text-xs font-semibold text-amber-800 dark:text-amber-300">
          {tender.warnings.join(" ")}
        </div>
      )}

      {error && (
        <div className="p-4 rounded-2xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-900/50 text-xs font-semibold text-rose-700 dark:text-rose-300">
          {error}
        </div>
      )}

      <SummaryDashboard tender={tender} />

      <div className="flex flex-wrap gap-2">
        {(
          [
            { id: "matrix", label: `Compliance Matrix (${tender.requirements.length})` },
            { id: "eligibility", label: "Eligibility & Bid Readiness" },
            { id: "risks", label: `Risks & Metadata (${tender.risks.length})` },
            { id: "assistant", label: "Tender AI Assistant" },
          ] as { id: ActiveTab; label: string }[]
        ).map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => setActiveTab(tab.id)}
            className={`text-[11px] font-black uppercase tracking-widest px-5 py-3 rounded-2xl transition-colors cursor-pointer ${
              activeTab === tab.id
                ? "bg-slate-900 text-white dark:bg-white dark:text-black"
                : "bg-white dark:bg-slate-900 text-slate-500 border border-slate-200 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-800"
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {activeTab === "matrix" && (
        <ComplianceMatrix
          requirements={tender.requirements}
          onSelectRequirement={setSelectedReq}
          onUpdateRequirement={handleUpdateReq}
          onDeleteRequirement={handleDeleteReq}
        />
      )}

      {activeTab === "eligibility" && (
        <EligibilityPanel tenderId={tender.id} filename={tender.filename} />
      )}

      {activeTab === "risks" && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <Card className="p-8 space-y-4">
            <h3 className="text-[10px] font-bold text-slate-400 uppercase tracking-[0.2em]">
              Key Tender Metadata
            </h3>
            <dl className="space-y-3 text-sm">
              {[
                ["Issuing Authority", tender.metadata.issuing_authority],
                ["EMD Amount", tender.metadata.emd_amount],
                ["Minimum Turnover", tender.metadata.minimum_turnover],
                ["Experience Required", tender.metadata.experience_required],
                ["Submission Deadline", tender.metadata.submission_deadline],
                ["Bid Validity", tender.metadata.validity_period],
              ].map(([label, val]) => (
                <div key={String(label)} className="flex justify-between gap-4 border-b border-slate-100 dark:border-slate-800 pb-2">
                  <dt className="text-slate-500">{label}</dt>
                  <dd className="font-bold text-right">{val || "Not specified"}</dd>
                </div>
              ))}
            </dl>
          </Card>

          <Card className="p-8 space-y-4">
            <h3 className="text-[10px] font-bold text-slate-400 uppercase tracking-[0.2em]">
              Identified Commercial &amp; Compliance Risks
            </h3>
            {tender.risks.length === 0 ? (
              <p className="text-sm text-slate-500">No major risk clauses flagged.</p>
            ) : (
              tender.risks.map((risk, idx) => (
                <div key={idx} className="rounded-2xl border border-slate-100 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-800/30 p-4">
                  <div className="flex items-center justify-between gap-2">
                    <span className="flex items-center gap-1.5 font-bold text-sm">
                      <AlertTriangle className="h-4 w-4 text-amber-500" />
                      {risk.title}
                    </span>
                    <span className="text-[10px] font-mono font-bold bg-amber-50 text-amber-700 px-2.5 py-0.5 rounded-full">
                      {risk.severity} · p.{risk.page_number}
                    </span>
                  </div>
                  <p className="mt-2 text-xs italic text-slate-500">&ldquo;{risk.supporting_quote}&rdquo;</p>
                  {risk.mitigation && (
                    <p className="mt-1.5 text-xs text-slate-600 dark:text-slate-300">
                      Mitigation: {risk.mitigation}
                    </p>
                  )}
                </div>
              ))
            )}
          </Card>
        </div>
      )}

      {activeTab === "assistant" && <TenderAssistant tenderId={tender.id} />}

      <RequirementDrawer
        requirement={selectedReq}
        onClose={() => setSelectedReq(null)}
        onStatusChange={(id: string, status: RequirementStatus) => handleUpdateReq(id, { status })}
      />
    </div>
  );
}
