"use client";

import React from "react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import type { TenderAnalysisResponse } from "@/types/tender";

const COLORS: Record<string, string> = {
  Technical: "#3b82f6",
  Financial: "#f59e0b",
  Legal: "#ef4444",
  Eligibility: "#8b5cf6",
  Administrative: "#06b6d4",
  Other: "#64748b",
  compliant: "#10b981",
  exception: "#f43f5e",
  clarify: "#f59e0b",
  pending: "#94a3b8",
};

export function SummaryDashboard({ tender }: { tender: TenderAnalysisResponse }) {
  const categoryData = React.useMemo(() => {
    const counts: Record<string, number> = {};
    for (const r of tender.requirements) {
      counts[r.category] = (counts[r.category] || 0) + 1;
    }
    return Object.entries(counts).map(([name, value]) => ({ name, value }));
  }, [tender.requirements]);

  const statusData = React.useMemo(() => {
    const counts: Record<string, number> = {};
    for (const r of tender.requirements) {
      counts[r.status] = (counts[r.status] || 0) + 1;
    }
    return Object.entries(counts).map(([name, value]) => ({ name, value }));
  }, [tender.requirements]);

  const technical = tender.requirements.filter((r) => r.category === "Technical").length;
  const financial = tender.requirements.filter((r) => r.category === "Financial").length;
  const legal = tender.requirements.filter((r) => r.category === "Legal").length;
  const compliant = tender.requirements.filter((r) => r.status === "compliant").length;
  const total = tender.requirements.length;

  return (
    <div className="space-y-8">
      {/* Original 5-card KPI row */}
      <div className="grid grid-cols-2 lg:grid-cols-5 gap-4">
        <div className="bg-white dark:bg-slate-900 p-6 rounded-3xl border border-slate-200 dark:border-slate-800 shadow-sm col-span-2 lg:col-span-1">
          <span className="text-[10px] font-bold text-slate-400 uppercase tracking-widest block mb-2">
            Total Needs
          </span>
          <div className="flex items-baseline gap-2">
            <span className="text-4xl font-extrabold">{total}</span>
            <span className="text-emerald-500 text-xs font-bold font-mono tracking-tighter">
              {tender.page_count} Pages
            </span>
          </div>
        </div>
        {[
          { label: "Technical", count: technical, color: "text-blue-600 dark:text-blue-400" },
          { label: "Financial", count: financial, color: "text-amber-600 dark:text-amber-400" },
          { label: "Legal", count: legal, color: "text-rose-600 dark:text-rose-400" },
          { label: "Compliant", count: `${compliant}/${total}`, color: "text-emerald-600 dark:text-emerald-400" },
        ].map((s) => (
          <div
            key={s.label}
            className="bg-white dark:bg-slate-900 p-6 rounded-3xl border border-slate-200 dark:border-slate-800 shadow-sm flex flex-col justify-center"
          >
            <span className="text-[10px] font-bold text-slate-400 uppercase tracking-widest block mb-2">
              {s.label}
            </span>
            <span className={`text-2xl font-extrabold ${s.color}`}>{s.count}</span>
          </div>
        ))}
      </div>

      {/* Restrained rounded-3xl Recharts panels */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="bg-white dark:bg-slate-900 p-7 rounded-3xl border border-slate-200 dark:border-slate-800 shadow-sm transition-colors">
          <h3 className="text-[10px] font-bold text-slate-400 dark:text-slate-500 uppercase tracking-[0.2em] mb-6">
            Requirement Distribution
          </h3>
          <div className="h-[240px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={categoryData}>
                <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#94a3b820" />
                <XAxis
                  dataKey="name"
                  axisLine={false}
                  tickLine={false}
                  tick={{ fontSize: 10, fontWeight: 700, fill: "#94a3b8" }}
                  dy={10}
                />
                <YAxis
                  allowDecimals={false}
                  axisLine={false}
                  tickLine={false}
                  tick={{ fontSize: 10, fontWeight: 700, fill: "#94a3b8" }}
                />
                <Tooltip
                  cursor={{ fill: "rgba(148, 163, 184, 0.1)" }}
                  contentStyle={{
                    borderRadius: "16px",
                    border: "none",
                    boxShadow: "0 10px 25px -5px rgb(0 0 0 / 0.18)",
                    backgroundColor: "#0F172A",
                    color: "#fff",
                    padding: "10px 14px",
                  }}
                />
                <Bar dataKey="value" radius={[8, 8, 0, 0]} barSize={40}>
                  {categoryData.map((entry) => (
                    <Cell key={entry.name} fill={COLORS[entry.name] || "#64748b"} />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="bg-white dark:bg-slate-900 p-7 rounded-3xl border border-slate-200 dark:border-slate-800 shadow-sm transition-colors flex flex-col">
          <h3 className="text-[10px] font-bold text-slate-400 dark:text-slate-500 uppercase tracking-[0.2em] mb-6">
            Status Breakdown
          </h3>
          <div className="flex-1 flex flex-col md:flex-row items-center gap-8">
            <div className="h-[220px] w-full md:w-1/2">
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie
                    data={statusData}
                    innerRadius={70}
                    outerRadius={95}
                    paddingAngle={8}
                    dataKey="value"
                    stroke="none"
                  >
                    {statusData.map((entry) => (
                      <Cell key={entry.name} fill={COLORS[entry.name] || "#94a3b8"} />
                    ))}
                  </Pie>
                  <Tooltip
                    contentStyle={{
                      borderRadius: "16px",
                      border: "none",
                      backgroundColor: "#0F172A",
                      color: "#fff",
                    }}
                  />
                </PieChart>
              </ResponsiveContainer>
            </div>
            <div className="w-full md:w-1/2 space-y-3.5">
              {statusData.map((item) => (
                <div key={item.name} className="flex items-center justify-between">
                  <div className="flex items-center gap-3">
                    <div
                      className="w-2.5 h-2.5 rounded-full"
                      style={{ backgroundColor: COLORS[item.name] || "#94a3b8" }}
                    />
                    <span className="text-[10px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                      {item.name}
                    </span>
                  </div>
                  <span className="text-sm font-black text-slate-900 dark:text-white">{item.value}</span>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
