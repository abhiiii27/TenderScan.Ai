"use client";

import React from "react";
import { XCircle } from "lucide-react";
import type { RequirementItem, RequirementStatus } from "@/types/tender";

interface RequirementDrawerProps {
  requirement: RequirementItem | null;
  onClose: () => void;
  onStatusChange: (reqId: string, status: RequirementStatus) => void;
}

export function RequirementDrawer({
  requirement,
  onClose,
  onStatusChange,
}: RequirementDrawerProps) {
  React.useEffect(() => {
    if (!requirement) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [requirement, onClose]);

  if (!requirement) return null;

  return (
    <div className="fixed inset-0 z-[80] flex justify-end" role="dialog" aria-modal="true">
      <div
        onClick={onClose}
        className="fixed inset-0 bg-slate-900/60 backdrop-blur-md"
        aria-hidden="true"
      />
      <aside className="relative z-[90] h-full w-full max-w-xl bg-white dark:bg-slate-900 shadow-2xl flex flex-col">
        <div className="p-8 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between">
          <div>
            <span className="text-[10px] font-bold text-emerald-500 uppercase tracking-widest block mb-1">
              Audit Deep Dive
            </span>
            <h2 className="text-2xl font-extrabold text-slate-900 dark:text-white">
              Requirement Insight
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close requirement drawer"
            className="p-2 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-full transition-colors cursor-pointer"
          >
            <XCircle className="w-8 h-8 text-slate-300 dark:text-slate-700" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-8 space-y-8">
          <section>
            <h4 className="text-[10px] font-bold text-slate-400 dark:text-slate-500 uppercase tracking-widest mb-4">
              The Requirement
            </h4>
            <div className="bg-slate-50 dark:bg-slate-800/50 p-6 rounded-[28px] border border-slate-100 dark:border-slate-800">
              <p className="text-lg font-bold text-slate-900 dark:text-white leading-relaxed">
                {requirement.requirement}
              </p>
            </div>
          </section>

          <section className="grid grid-cols-2 gap-4">
            <div className="p-4 bg-white dark:bg-slate-800 border border-slate-100 dark:border-slate-700 rounded-2xl">
              <span className="text-[9px] font-bold text-slate-400 uppercase tracking-widest block mb-1">
                Found on Page
              </span>
              <span className="text-xl font-black text-slate-900 dark:text-white font-mono">
                {requirement.page_number}
              </span>
            </div>
            <div className="p-4 bg-white dark:bg-slate-800 border border-slate-100 dark:border-slate-700 rounded-2xl">
              <span className="text-[9px] font-bold text-slate-400 uppercase tracking-widest block mb-1">
                Obligation &amp; Keyword
              </span>
              <span className="text-base font-black text-emerald-600 dark:text-emerald-400 uppercase">
                {requirement.obligation_type} ({requirement.keyword})
              </span>
            </div>
          </section>

          <section>
            <h4 className="text-[10px] font-bold text-slate-400 dark:text-slate-500 uppercase tracking-widest mb-4">
              Supporting PDF Evidence
            </h4>
            <div className="bg-slate-50 dark:bg-slate-800/50 p-6 rounded-[28px] border border-slate-100 dark:border-slate-800">
              <p className="text-sm font-medium text-slate-700 dark:text-slate-300 leading-relaxed italic">
                &ldquo;{requirement.supporting_quote}&rdquo;
              </p>
            </div>
          </section>

          {requirement.reasoning && (
            <section>
              <h4 className="text-[10px] font-bold text-slate-400 dark:text-slate-500 uppercase tracking-widest mb-4">
                AI Reasoning &amp; Insight
              </h4>
              <div className="bg-emerald-50/50 dark:bg-emerald-950/20 p-6 rounded-[28px] border border-emerald-100/50 dark:border-emerald-900/30">
                <p className="text-sm font-semibold text-slate-700 dark:text-slate-300 leading-relaxed italic">
                  &ldquo;{requirement.reasoning}&rdquo;
                </p>
              </div>
            </section>
          )}

          <section>
            <h4 className="text-[10px] font-bold text-slate-400 dark:text-slate-500 uppercase tracking-widest mb-4">
              Compliance Status
            </h4>
            <div className="flex flex-wrap gap-2">
              {(["pending", "compliant", "exception", "clarify"] as RequirementStatus[]).map((status) => (
                <button
                  key={status}
                  type="button"
                  onClick={() => onStatusChange(requirement.id, status)}
                  className={`px-6 py-3 rounded-2xl text-xs font-bold uppercase tracking-widest border transition-all cursor-pointer ${
                    requirement.status === status
                      ? "bg-slate-900 text-white border-slate-900 dark:bg-white dark:text-black dark:border-white"
                      : "bg-white text-slate-400 border-slate-100 dark:bg-slate-800 dark:text-slate-500 dark:border-transparent"
                  }`}
                >
                  {status}
                </button>
              ))}
            </div>
          </section>
        </div>

        <div className="p-6 sm:p-8 border-t border-slate-100 dark:border-slate-800">
          <button
            type="button"
            onClick={onClose}
            className="w-full bg-slate-950 dark:bg-white text-white dark:text-black py-3.5 rounded-2xl font-bold uppercase tracking-widest hover:bg-slate-800 dark:hover:bg-slate-200 transition-colors cursor-pointer"
          >
            Save &amp; Close
          </button>
        </div>
      </aside>
    </div>
  );
}
