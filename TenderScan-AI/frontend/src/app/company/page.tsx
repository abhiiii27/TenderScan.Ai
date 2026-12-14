"use client";

import React from "react";
import { CheckCircle2, FileText, Trash2, Upload } from "lucide-react";
import { Button, Card, Input, Textarea } from "@/components/ui/primitives";
import {
  deleteCompanyDocument,
  getCompanyProfile,
  uploadCompanyDocument,
  upsertCompanyProfile,
} from "@/lib/api";
import type { CompanyProfile } from "@/types/tender";

export default function CompanyProfilePage() {
  const [profile, setProfile] = React.useState<CompanyProfile | null>(null);
  const [companyName, setCompanyName] = React.useState("");
  const [regNumber, setRegNumber] = React.useState("");
  const [years, setYears] = React.useState(0);
  const [turnover, setTurnover] = React.useState(0);
  const [certsInput, setCertsInput] = React.useState("");
  const [capabilities, setCapabilities] = React.useState("");
  const [projects, setProjects] = React.useState("");

  const [docType, setDocType] = React.useState("");
  const [docFile, setDocFile] = React.useState<File | null>(null);
  const fileInputRef = React.useRef<HTMLInputElement>(null);
  const [saving, setSaving] = React.useState(false);
  const [uploading, setUploading] = React.useState(false);
  const [message, setMessage] = React.useState<string | null>(null);
  const [error, setError] = React.useState<string | null>(null);

  React.useEffect(() => {
    getCompanyProfile()
      .then((data) => {
        if (!data) return;
        setProfile(data);
        setCompanyName(data.company_name);
        setRegNumber(data.registration_number || "");
        setYears(data.years_in_operation);
        setTurnover(data.annual_turnover_usd);
        setCertsInput(data.certifications.join(", "));
        setCapabilities(data.capabilities_summary);
        setProjects(data.past_projects_summary);
      })
      .catch(() => {});
  }, []);

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setError(null);
    setMessage(null);
    try {
      const updated = await upsertCompanyProfile({
        company_name: companyName.trim(),
        registration_number: regNumber.trim() || undefined,
        years_in_operation: Number(years) || 0,
        annual_turnover_usd: Number(turnover) || 0,
        certifications: certsInput
          .split(",")
          .map((s) => s.trim())
          .filter(Boolean),
        capabilities_summary: capabilities.trim(),
        past_projects_summary: projects.trim(),
      });
      setProfile(updated);
      setMessage("Company profile saved.");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to save profile.");
    } finally {
      setSaving(false);
    }
  };

  const handleUploadDoc = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!docFile || !docType.trim()) return;
    setUploading(true);
    setError(null);
    setMessage(null);
    try {
      const newDoc = await uploadCompanyDocument(docType, docFile);
      setProfile((prev) =>
        prev ? { ...prev, documents: [...prev.documents, newDoc] } : prev
      );
      setDocType("");
      setDocFile(null);
      if (fileInputRef.current) fileInputRef.current.value = "";
      setMessage("Document uploaded.");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to upload document.");
    } finally {
      setUploading(false);
    }
  };

  const handleDeleteDoc = async (id: string) => {
    try {
      await deleteCompanyDocument(id);
      setProfile((prev) =>
        prev ? { ...prev, documents: prev.documents.filter((d) => d.id !== id) } : prev
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to delete document.");
    }
  };

  return (
    <div className="max-w-4xl mx-auto space-y-8">
      <div>
        <h1 className="text-3xl font-extrabold tracking-tight">Company Profile &amp; Credentials</h1>
        <p className="mt-2 text-sm text-slate-500 dark:text-slate-400">
          Maintain verified company financials, certifications, and submission documents for automated tender eligibility checks.
        </p>
      </div>

      {message && (
        <div className="flex items-center gap-2 rounded-2xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm font-semibold text-emerald-700 dark:border-emerald-900/50 dark:bg-emerald-950/40 dark:text-emerald-300">
          <CheckCircle2 className="h-4 w-4 shrink-0" />
          <span>{message}</span>
        </div>
      )}
      {error && (
        <div className="rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm font-semibold text-rose-700 dark:border-rose-900/50 dark:bg-rose-950/40 dark:text-rose-300">
          {error}
        </div>
      )}

      <Card className="p-8">
        <form onSubmit={handleSaveProfile} className="space-y-5">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label className="mb-1.5 block text-[10px] font-bold uppercase tracking-widest text-slate-400">
                Company Name
              </label>
              <Input value={companyName} onChange={(e) => setCompanyName(e.target.value)} required />
            </div>
            <div>
              <label className="mb-1.5 block text-[10px] font-bold uppercase tracking-widest text-slate-400">
                Registration / Tax ID
              </label>
              <Input value={regNumber} onChange={(e) => setRegNumber(e.target.value)} />
            </div>
            <div>
              <label className="mb-1.5 block text-[10px] font-bold uppercase tracking-widest text-slate-400">
                Years in Operation
              </label>
              <Input type="number" min={0} value={years} onChange={(e) => setYears(Number(e.target.value))} />
            </div>
            <div>
              <label className="mb-1.5 block text-[10px] font-bold uppercase tracking-widest text-slate-400">
                Annual Turnover (USD)
              </label>
              <Input type="number" min={0} value={turnover} onChange={(e) => setTurnover(Number(e.target.value))} />
            </div>
          </div>

          <div>
            <label className="mb-1.5 block text-[10px] font-bold uppercase tracking-widest text-slate-400">
              Certifications (comma-separated)
            </label>
            <Input
              placeholder="ISO 9001, ISO 27001, SOC 2 Type II"
              value={certsInput}
              onChange={(e) => setCertsInput(e.target.value)}
            />
          </div>

          <div>
            <label className="mb-1.5 block text-[10px] font-bold uppercase tracking-widest text-slate-400">
              Technical Capabilities Summary
            </label>
            <Textarea
              rows={3}
              value={capabilities}
              onChange={(e) => setCapabilities(e.target.value)}
              placeholder="Cloud infrastructure, cybersecurity, enterprise software delivery..."
            />
          </div>

          <div>
            <label className="mb-1.5 block text-[10px] font-bold uppercase tracking-widest text-slate-400">
              Past Projects &amp; References
            </label>
            <Textarea
              rows={3}
              value={projects}
              onChange={(e) => setProjects(e.target.value)}
              placeholder="Relevant completed contracts and public-sector references..."
            />
          </div>

          <Button type="submit" disabled={saving}>
            {saving ? "Saving..." : "Save Company Profile"}
          </Button>
        </form>
      </Card>

      <Card className="p-8 space-y-5">
        <h2 className="text-lg font-extrabold">Stored Compliance Documents</h2>
        <form onSubmit={handleUploadDoc} className="flex flex-col gap-3 sm:flex-row">
          <Input
            placeholder="Document type (e.g. ISO 9001 Certificate)"
            value={docType}
            onChange={(e) => setDocType(e.target.value)}
            required
          />
          <Input
            ref={fileInputRef}
            type="file"
            accept=".pdf,.txt,.doc,.docx"
            onChange={(e) => setDocFile(e.target.files?.[0] || null)}
            required
          />
          <Button type="submit" disabled={!profile || !docFile || !docType.trim() || uploading}>
            <Upload className="h-4 w-4" />
            {uploading ? "Uploading..." : "Upload"}
          </Button>
        </form>

        {!profile && (
          <p className="text-xs text-slate-500">Save your company profile first before uploading documents.</p>
        )}

        <div className="divide-y divide-slate-100 dark:divide-slate-800">
          {(profile?.documents || []).length === 0 ? (
            <p className="py-4 text-xs text-slate-400">No compliance documents uploaded yet.</p>
          ) : (
            (profile?.documents || []).map((doc) => (
              <div key={doc.id} className="flex items-center justify-between py-3">
                <div className="flex items-center gap-3">
                  <FileText className="h-4 w-4 text-slate-400" />
                  <div>
                    <p className="text-sm font-bold">{doc.doc_type}</p>
                    <p className="text-xs text-slate-500 font-mono">{doc.filename}</p>
                  </div>
                </div>
                <button
                  type="button"
                  aria-label={`Delete ${doc.doc_type}`}
                  onClick={() => handleDeleteDoc(doc.id)}
                  className="rounded-xl p-2 text-slate-400 hover:bg-rose-50 hover:text-rose-600 dark:hover:bg-rose-950/40 cursor-pointer"
                >
                  <Trash2 className="h-4 w-4" />
                </button>
              </div>
            ))
          )}
        </div>
      </Card>
    </div>
  );
}
