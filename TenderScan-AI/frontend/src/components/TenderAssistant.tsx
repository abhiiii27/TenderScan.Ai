"use client";

import React from "react";
import { MessageSquare, Send } from "lucide-react";
import { Badge, Button, Card, Input } from "@/components/ui/primitives";
import { askTenderAssistant } from "@/lib/api";
import type { ChatResponse } from "@/types/tender";

interface Message {
  role: "user" | "assistant";
  text: string;
  citations?: ChatResponse["citations"];
}

export function TenderAssistant({ tenderId }: { tenderId: string }) {
  const [question, setQuestion] = React.useState("");
  const [messages, setMessages] = React.useState<Message[]>([]);
  const [loading, setLoading] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);

  const handleAsk = async (e: React.FormEvent) => {
    e.preventDefault();
    const q = question.trim();
    if (!q || loading) return;
    setMessages((prev) => [...prev, { role: "user", text: q }]);
    setQuestion("");
    setLoading(true);
    setError(null);
    try {
      const res = await askTenderAssistant(tenderId, q);
      setMessages((prev) => [
        ...prev,
        { role: "assistant", text: res.answer, citations: res.citations },
      ]);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Assistant request failed.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <Card className="flex h-[520px] flex-col overflow-hidden">
      <div className="flex items-center gap-2 border-b border-slate-100 px-6 py-4 dark:border-slate-800">
        <MessageSquare className="h-4 w-4 text-emerald-500" />
        <h3 className="text-sm font-extrabold">Tender AI Assistant (Source-Grounded)</h3>
      </div>

      <div className="flex-1 space-y-4 overflow-y-auto p-6">
        {messages.length === 0 && (
          <p className="text-sm text-slate-500">
            Ask any question about EMD, payment terms, penalties, technical SLAs, or submission deadlines. Answers cite exact page numbers and quotes.
          </p>
        )}
        {messages.map((m, idx) => (
          <div
            key={idx}
            className={
              m.role === "user"
                ? "ml-auto max-w-[85%] rounded-2xl bg-[#0F172A] px-4 py-3 text-sm text-white dark:bg-white dark:text-slate-900"
                : "max-w-[90%] space-y-2 rounded-2xl border border-slate-100 bg-slate-50 p-4 text-sm dark:border-slate-800 dark:bg-slate-800/50"
            }
          >
            <p className="whitespace-pre-wrap leading-relaxed">{m.text}</p>
            {m.citations && m.citations.length > 0 && (
              <div className="space-y-1.5 border-t border-slate-200 pt-2 dark:border-slate-700">
                {m.citations.map((c, ci) => (
                  <div key={ci} className="text-xs text-slate-500 dark:text-slate-400">
                    <Badge className="mr-1.5 bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950/60 dark:text-emerald-300">
                      Page {c.page_number}
                    </Badge>
                    <span className="italic">&ldquo;{c.quote}&rdquo;</span>
                  </div>
                ))}
              </div>
            )}
          </div>
        ))}
        {loading && (
          <div className="max-w-[60%] rounded-2xl border border-slate-100 bg-slate-50 px-4 py-3 text-xs font-semibold text-slate-500 dark:border-slate-800 dark:bg-slate-800/50">
            Searching tender pages and generating cited answer...
          </div>
        )}
        {error && <p className="text-xs font-semibold text-rose-600">{error}</p>}
      </div>

      <form onSubmit={handleAsk} className="flex gap-2 border-t border-slate-100 p-4 dark:border-slate-800">
        <Input
          value={question}
          onChange={(e) => setQuestion(e.target.value)}
          placeholder="Ask about EMD, turnover, SLA penalties, or deadlines..."
          disabled={loading}
        />
        <Button type="submit" disabled={loading || !question.trim()}>
          <Send className="h-4 w-4" />
        </Button>
      </form>
    </Card>
  );
}
