"use client";

import React from "react";
import Link from "next/link";
import { AlertTriangle, CheckCircle2, Download, HelpCircle, Play, XCircle } from "lucide-react";
import { Badge, Button, Card } from "@/components/ui/primitives";
import { downloadReadinessPdf, runEligibilityCheck } from "@/lib/api";
import type { BidReadinessReport } from "@/types/tender";

export function EligibilityPanel({ tenderId, filename }: { tenderId: string; filename: string }) {
  const [report, setReport] = React.useState<BidReadinessReport | null>(null);
  const [loading, setLoading] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);

  const handleRun = async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await runEligibilityCheck(tenderId);
      setReport(res);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to run eligibility check.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="space-y-6">
      <Card className="p-8">
        <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
          <div>
            <h3 className="text-xl font-extrabold">Company Eligibility &amp; Bid Readiness</h3>
            <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">
              Compare tender requirements and required submission documents against your saved Company Profile.
            </p>
          </div>
          <div className="flex flex-wrap gap-3">
            <Button onClick={handleRun} disabled={loading}>
              <Play className="h-4 w-4" />
              {loading ? "Evaluating..." : "Run Eligibility Check"}
            </Button>
            <Button variant="outline" onClick={() => downloadReadinessPdf(tenderId, filename)}>
              <Download className="h-4 w-4" />
              Export PDF Report
            </Button>
          </div>
        </div>

        {error && (
          <div className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm font-semibold text-rose-700 dark:border-rose-900/50 dark:bg-rose-950/40 dark:text-rose-300">
            <span>{error}</span>
            {error.toLowerCase().includes("company profile") && (
              <Link href="/company" className="font-bold underline">
                Set up Company Profile
              </Link>
            )}
          </div>
        )}
      </Card>

      {report && (
        <>
          <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
            <Card className="p-6">
              <p className="text-[10px] font-bold uppercase tracking-widest text-slate-400">Readiness Score</p>
              <p className="mt-2 text-3xl font-extrabold">{report.readiness_score}/100</p>
              <Badge
                className={
                  report.overall_verdict === "READY"
                    ? "mt-2 bg-emerald-50 text-emerald-700 border-emerald-200"
                    : report.overall_verdict === "NOT_READY"
                    ? "mt-2 bg-rose-50 text-rose-700 border-rose-200"
                    : "mt-2 bg-amber-50 text-amber-700 border-amber-200"
                }
              >
                {report.overall_verdict}
              </Badge>
            </Card>
            <Card className="p-6">
              <p className="text-[10px] font-bold uppercase tracking-widest text-slate-400">PASS</p>
              <p className="mt-2 text-3xl font-extrabold text-emerald-600">{report.pass_count}</p>
            </Card>
            <Card className="p-6">
              <p className="text-[10px] font-bold uppercase tracking-widest text-slate-400">FAIL</p>
              <p className="mt-2 text-3xl font-extrabold text-rose-600">{report.fail_count}</p>
            </Card>
            <Card className="p-6">
              <p className="text-[10px] font-bold uppercase tracking-widest text-slate-400">Needs Verification</p>
              <p className="mt-2 text-3xl font-extrabold text-amber-600">{report.needs_verification_count}</p>
            </Card>
          </div>

          {report.missing_documents.length > 0 && (
            <Card className="p-8">
              <h4 className="mb-4 text-[10px] font-bold uppercase tracking-[0.2em] text-slate-400">
                Required Submission Documents Checklist
              </h4>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                {report.missing_documents.map((doc, i) => (
                  <div
                    key={i}
                    className="flex items-center justify-between rounded-2xl border border-slate-100 dark:border-slate-800 px-4 py-3 text-sm"
                  >
                    <span className="font-semibold">{doc.document_name}</span>
                    <Badge
                      className={
                        doc.status === "PRESENT"
                          ? "bg-emerald-50 text-emerald-700 border-emerald-200"
                          : "bg-rose-50 text-rose-700 border-rose-200"
                      }
                    >
                      {doc.status}
                    </Badge>
                  </div>
                ))}
              </div>
            </Card>
          )}

          <Card className="divide-y divide-slate-100 dark:divide-slate-800 overflow-hidden">
            {report.items.map((item) => (
              <div key={item.requirement_id} className="space-y-1.5 p-6">
                <div className="flex items-center gap-2">
                  {item.verdict === "PASS" ? (
                    <CheckCircle2 className="h-4 w-4 text-emerald-500" />
                  ) : item.verdict === "FAIL" ? (
                    <XCircle className="h-4 w-4 text-rose-500" />
                  ) : (
                    <HelpCircle className="h-4 w-4 text-amber-500" />
                  )}
                  <span className="text-xs font-extrabold">{item.verdict}</span>
                  <span className="text-xs text-slate-400 font-mono">Page {item.page_number}</span>
                </div>
                <p className="text-sm font-semibold">{item.requirement}</p>
                <p className="text-xs text-slate-500">{item.evidence}</p>
                {item.gap && (
                  <p className="flex items-center gap-1 text-xs font-semibold text-rose-600">
                    <AlertTriangle className="h-3.5 w-3.5" />
                    {item.gap}
                  </p>
                )}
              </div>
            ))}
          </Card>
        </>
      )}
    </div>
  );
}
