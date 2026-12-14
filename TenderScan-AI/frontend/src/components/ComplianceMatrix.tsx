"use client";

import React from "react";
import { CheckCircle2, Clock, Edit2, HelpCircle, Search, Trash2, XCircle } from "lucide-react";
import type { Category, ObligationType, RequirementItem, RequirementStatus } from "@/types/tender";

interface ComplianceMatrixProps {
  requirements: RequirementItem[];
  onSelectRequirement: (req: RequirementItem) => void;
  onUpdateRequirement: (
    reqId: string,
    updates: Partial<Pick<RequirementItem, "status" | "notes" | "requirement">>
  ) => void;
  onDeleteRequirement: (reqId: string) => void;
}

export function ComplianceMatrix({
  requirements,
  onSelectRequirement,
  onUpdateRequirement,
  onDeleteRequirement,
}: ComplianceMatrixProps) {
  const [search, setSearch] = React.useState("");
  const [categoryFilter, setCategoryFilter] = React.useState<Category | "All">("All");
  const [obligationFilter, setObligationFilter] = React.useState<ObligationType | "All">("All");
  const [sortBy, setSortBy] = React.useState<"page" | "priority" | "category">("page");
  const [editingNotesId, setEditingNotesId] = React.useState<string | null>(null);

  const filtered = React.useMemo(() => {
    const list = requirements.filter((r) => {
      const matchCat = categoryFilter === "All" || r.category === categoryFilter;
      const matchObl = obligationFilter === "All" || r.obligation_type === obligationFilter;
      const q = search.trim().toLowerCase();
      const matchSearch =
        !q ||
        r.requirement.toLowerCase().includes(q) ||
        r.supporting_quote.toLowerCase().includes(q) ||
        (r.notes || "").toLowerCase().includes(q);
      return matchCat && matchObl && matchSearch;
    });

    return [...list].sort((a, b) => {
      if (sortBy === "page") return a.page_number - b.page_number;
      if (sortBy === "category") return a.category.localeCompare(b.category);
      const order = { High: 0, Medium: 1, Low: 2 };
      return order[a.priority] - order[b.priority];
    });
  }, [requirements, categoryFilter, obligationFilter, search, sortBy]);

  const getStatusIcon = (status: RequirementStatus) => {
    switch (status) {
      case "compliant":
        return <CheckCircle2 className="w-4 h-4 text-emerald-500" />;
      case "exception":
        return <XCircle className="w-4 h-4 text-rose-500" />;
      case "clarify":
        return <HelpCircle className="w-4 h-4 text-amber-500" />;
      default:
        return <Clock className="w-4 h-4 text-slate-400" />;
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4">
        <div className="bg-white dark:bg-slate-900 p-2.5 rounded-[24px] border border-slate-200 dark:border-slate-800 shadow-sm flex flex-col md:flex-row items-center gap-3">
          <div className="relative flex-1 group w-full">
            <Search className="absolute left-4 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
            <input
              type="text"
              placeholder="Search requirements, quotes or notes..."
              className="w-full bg-slate-50 dark:bg-slate-800/50 border-none focus:bg-white dark:focus:bg-slate-800 focus:ring-1 focus:ring-slate-200 dark:focus:ring-slate-700 rounded-[18px] py-3.5 pl-11 pr-4 text-sm transition-all outline-none font-medium dark:text-white"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </div>

          <div className="h-8 w-px bg-slate-200 dark:bg-slate-800 hidden md:block mx-1" />

          <div className="flex items-center gap-2 overflow-x-auto w-full md:w-auto py-1">
            {(["All", "Technical", "Financial", "Legal", "Eligibility", "Other"] as (Category | "All")[]).map(
              (cat) => (
                <button
                  key={cat}
                  type="button"
                  onClick={() => setCategoryFilter(cat)}
                  className={`text-[11px] font-black uppercase tracking-widest px-4 py-2.5 rounded-2xl transition-colors whitespace-nowrap cursor-pointer ${
                    categoryFilter === cat
                      ? "bg-slate-900 text-white dark:bg-white dark:text-black"
                      : "bg-slate-100 text-slate-500 hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-400 dark:hover:bg-slate-700"
                  }`}
                >
                  {cat}
                </button>
              )
            )}
          </div>

          <div className="h-8 w-px bg-slate-200 dark:bg-slate-800 hidden md:block mx-1" />

          <select
            aria-label="Sort requirements"
            value={sortBy}
            onChange={(e) => setSortBy(e.target.value as "page" | "priority" | "category")}
            className="bg-slate-100 dark:bg-slate-800 border-none text-[11px] font-black uppercase tracking-widest px-4 py-3 rounded-2xl outline-none cursor-pointer dark:text-white"
          >
            <option value="page">Sort by Page</option>
            <option value="category">Sort by Category</option>
            <option value="priority">Sort by Priority</option>
          </select>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <span className="text-[10px] font-bold uppercase tracking-[0.2em] text-slate-400 ml-2">
            Obligation:
          </span>
          {(["All", "Mandatory", "Conditional", "Optional"] as (ObligationType | "All")[]).map((obl) => (
            <button
              key={obl}
              type="button"
              onClick={() => setObligationFilter(obl)}
              className={`text-[10px] font-bold px-3 py-1.5 rounded-full border transition-all cursor-pointer ${
                obligationFilter === obl
                  ? "bg-emerald-500/10 text-emerald-600 border-emerald-500/20 dark:bg-emerald-500/20 dark:text-emerald-400"
                  : "bg-white dark:bg-slate-900 text-slate-400 border-slate-100 dark:border-slate-800 hover:border-slate-300"
              }`}
            >
              {obl}
            </button>
          ))}
        </div>
      </div>

      <div className="bg-white dark:bg-slate-900 rounded-3xl border border-slate-200 dark:border-slate-800 shadow-sm overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse min-w-[880px]">
            <thead>
              <tr className="bg-slate-50/50 dark:bg-slate-800/40">
                <th className="px-6 py-5 text-[10px] font-bold uppercase tracking-widest text-slate-400 w-36 text-center">
                  Status
                </th>
                <th className="px-6 py-5 text-[10px] font-bold uppercase tracking-widest text-slate-400">
                  Structure &amp; Content
                </th>
                <th className="px-6 py-5 text-[10px] font-bold uppercase tracking-widest text-slate-400 w-28 text-center">
                  Reference
                </th>
                <th className="px-6 py-5 text-[10px] font-bold uppercase tracking-widest text-slate-400 w-24 text-right pr-8">
                  Actions
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {filtered.map((req) => (
                <tr key={req.id} className="group hover:bg-slate-50/40 dark:hover:bg-slate-800/30 transition-all">
                  <td className="px-6 py-6 text-center align-top">
                    <div className="inline-block relative">
                      <select
                        aria-label={`Status for requirement on page ${req.page_number}`}
                        value={req.status}
                        onChange={(e) =>
                          onUpdateRequirement(req.id, { status: e.target.value as RequirementStatus })
                        }
                        className={`appearance-none font-bold text-[10px] uppercase tracking-widest pl-8 pr-3 py-2 rounded-full border transition-all cursor-pointer outline-none ${
                          req.status === "compliant"
                            ? "text-emerald-600 border-emerald-100 bg-emerald-50/50"
                            : req.status === "exception"
                            ? "text-rose-600 border-rose-100 bg-rose-50/50"
                            : req.status === "clarify"
                            ? "text-amber-600 border-amber-100 bg-amber-50/50"
                            : "text-slate-500 border-slate-100 bg-slate-50 dark:bg-slate-800 dark:border-slate-700"
                        }`}
                      >
                        <option value="pending">Pending</option>
                        <option value="compliant">Compliant</option>
                        <option value="exception">Exception</option>
                        <option value="clarify">Clarify</option>
                      </select>
                      <div className="absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none">
                        {getStatusIcon(req.status)}
                      </div>
                    </div>
                  </td>

                  <td className="px-6 py-6 align-top">
                    <div className="flex flex-col gap-2">
                      <div className="flex flex-wrap items-center gap-2">
                        <span
                          className={`text-[9px] font-extrabold uppercase tracking-[0.15em] px-2 py-0.5 rounded-md border ${
                            req.category === "Technical"
                              ? "bg-blue-50 text-blue-700 border-blue-100"
                              : req.category === "Financial"
                              ? "bg-amber-50 text-amber-700 border-amber-100"
                              : req.category === "Legal"
                              ? "bg-rose-50 text-rose-700 border-rose-100"
                              : "bg-slate-50 text-slate-700 border-slate-100"
                          }`}
                        >
                          {req.category}
                        </span>
                        <span
                          className={`text-[9px] font-extrabold uppercase tracking-[0.15em] px-2 py-0.5 rounded-md border ${
                            req.obligation_type === "Mandatory"
                              ? "bg-rose-950 text-white border-rose-900"
                              : req.obligation_type === "Conditional"
                              ? "bg-amber-950 text-white border-amber-900"
                              : "bg-slate-100 text-slate-600 border-slate-200"
                          }`}
                        >
                          {req.obligation_type}
                        </span>
                        <span className="text-[10px] font-bold text-slate-400 font-mono italic">
                          Keyword: {req.keyword}
                        </span>
                      </div>

                      <button
                        type="button"
                        onClick={() => onSelectRequirement(req)}
                        className="text-left text-sm text-slate-800 dark:text-slate-200 leading-snug font-semibold hover:text-black dark:hover:text-white cursor-pointer"
                      >
                        {req.requirement}
                      </button>

                      <p className="text-xs italic text-slate-400">
                        &ldquo;{req.supporting_quote}&rdquo;
                      </p>

                      {(editingNotesId === req.id || req.notes) && (
                        <div className="mt-2 bg-slate-50/70 dark:bg-slate-800/50 p-3 rounded-xl border border-slate-100 dark:border-slate-700">
                          <input
                            type="text"
                            placeholder="Add compliance notes or internal comments..."
                            className="w-full bg-transparent border-none text-xs font-medium text-slate-600 dark:text-slate-300 outline-none"
                            value={req.notes || ""}
                            onChange={(e) => onUpdateRequirement(req.id, { notes: e.target.value })}
                            onBlur={() => setEditingNotesId(null)}
                          />
                        </div>
                      )}
                    </div>
                  </td>

                  <td className="px-6 py-6 text-center align-top">
                    <button
                      type="button"
                      onClick={() => onSelectRequirement(req)}
                      className="inline-flex items-center gap-2 bg-slate-50 dark:bg-slate-800 px-3 py-1.5 rounded-lg border border-slate-100 dark:border-slate-700 cursor-pointer"
                    >
                      <span className="font-mono text-[11px] font-bold text-slate-500 whitespace-nowrap">
                        PAGE {req.page_number}
                      </span>
                    </button>
                  </td>

                  <td className="px-6 py-6 pr-8 text-right align-top">
                    <div className="flex items-center justify-end gap-1">
                      <button
                        type="button"
                        aria-label="Add/Edit Notes"
                        onClick={() => setEditingNotesId(editingNotesId === req.id ? null : req.id)}
                        className={`p-2 rounded-xl border border-transparent hover:border-slate-200 transition-all cursor-pointer ${
                          req.notes ? "text-emerald-500" : "text-slate-400"
                        }`}
                      >
                        <Edit2 className="w-4 h-4" />
                      </button>
                      <button
                        type="button"
                        aria-label="Remove Requirement"
                        onClick={() => onDeleteRequirement(req.id)}
                        className="p-2 hover:bg-white dark:hover:bg-slate-800 rounded-xl border border-transparent hover:border-slate-200 transition-all cursor-pointer"
                      >
                        <Trash2 className="w-4 h-4 text-slate-400 hover:text-rose-500" />
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
              {filtered.length === 0 && (
                <tr>
                  <td colSpan={4} className="p-16 text-center">
                    <div className="flex flex-col items-center gap-3 bg-slate-50 dark:bg-slate-800/40 rounded-3xl p-8 max-w-sm mx-auto border border-slate-100 dark:border-slate-800">
                      <Search className="w-6 h-6 text-slate-300" />
                      <p className="text-slate-400 text-sm font-bold">Requirement not found in current view.</p>
                      <button
                        type="button"
                        onClick={() => {
                          setCategoryFilter("All");
                          setObligationFilter("All");
                          setSearch("");
                        }}
                        className="text-xs font-bold text-slate-900 dark:text-white underline underline-offset-4 cursor-pointer"
                      >
                        Reset Filters
                      </button>
                    </div>
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
