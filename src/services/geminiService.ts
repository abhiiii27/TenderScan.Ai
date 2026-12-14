import { AnalysisResult } from "../types";

export async function analyzeRequirements(
  pages: string[],
  fileName: string
): Promise<AnalysisResult> {
  const response = await fetch("/api/analyze", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ pages, fileName }),
  });

  if (!response.ok) {
    let message = "Failed to analyze document. Please try again.";
    try {
      const errData = await response.json();
      if (errData?.error) message = errData.error;
    } catch {
      // ignore non-json error
    }
    throw new Error(message);
  }

  const rawResult = await response.json();
  const list = Array.isArray(rawResult.requirements) ? rawResult.requirements : [];

  return {
    requirements: list.map((req: any, index: number) => ({
      ...req,
      id: `req-${Date.now()}-${index}`,
    })),
    documentName: fileName,
    totalRequirements: list.length,
    analysisDate: new Date().toISOString(),
  };
}
