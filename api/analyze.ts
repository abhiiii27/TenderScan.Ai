import { GoogleGenAI, Type } from "@google/genai";

const MODEL_CANDIDATES = [
  process.env.GEMINI_MODEL || "gemini-3.5-flash",
  "gemini-3.5-flash-lite",
];

export default async function handler(req: any, res: any) {
  if (req.method !== "POST") {
    return res.status(405).json({ error: "Method not allowed" });
  }

  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey || apiKey === "MY_GEMINI_API_KEY") {
    return res.status(503).json({
      error: "GEMINI_API_KEY is not configured on the server.",
    });
  }

  const { pages, fileName } = req.body || {};
  if (!Array.isArray(pages) || pages.length === 0) {
    return res.status(400).json({ error: "Extracted PDF pages are required." });
  }

  const fullTextWithPages = pages
    .map((text: string, index: number) => `[PAGE ${index + 1}]\n${text}`)
    .join("\n\n");

  const MAX_CHAR_LENGTH = 90000;
  const processedText = fullTextWithPages.substring(0, MAX_CHAR_LENGTH);

  const prompt = `
    You are an expert procurement and compliance analyst. Analyze the provided tender document text and extract all specific mandatory requirements.
    Requirements are often indicated by words like "shall", "must", "required", "will", "mandatory".

    Categorize each requirement as:
    - Technical: Specifications, engineering, methodology, performance, SLAs.
    - Financial: Pricing, insurance, bonds, audit, payment terms.
    - Legal: Compliance, liability, termination, governance, IP, GDPR.
    - Other: Administrative items, submission formats, etc.

    Document: ${String(fileName || "tender.pdf")}
    Text content:
    ${processedText}
  `;

  const ai = new GoogleGenAI({ apiKey });

  for (let i = 0; i < MODEL_CANDIDATES.length; i++) {
    const model = MODEL_CANDIDATES[i];
    try {
      const response = await ai.models.generateContent({
        model,
        contents: [{ role: "user", parts: [{ text: prompt }] }],
        config: {
          responseMimeType: "application/json",
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              requirements: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    requirement: { type: Type.STRING, description: "The full text of the requirement" },
                    category: { type: Type.STRING, enum: ["Technical", "Financial", "Legal", "Other"] },
                    pageNumber: { type: Type.NUMBER, description: "Estimated page number" },
                    keyword: { type: Type.STRING, description: "The mandatory word found (e.g. 'shall')" },
                    status: { type: Type.STRING, enum: ["pending", "compliant", "exception", "clarify"] },
                    priority: { type: Type.STRING, enum: ["High", "Medium", "Low"] },
                    reasoning: { type: Type.STRING, description: "Brief explanation of compliance impact." },
                  },
                  required: ["requirement", "category", "pageNumber", "keyword", "status", "priority", "reasoning"],
                },
              },
            },
            required: ["requirements"],
          },
        },
      });

      const raw = JSON.parse(response.text || '{"requirements": []}');
      return res.status(200).json({ requirements: raw.requirements || [] });
    } catch (err: any) {
      const status = err?.status || err?.code;
      const isLast = i === MODEL_CANDIDATES.length - 1;
      if (!isLast && (status === 404 || status === 503 || status === 504)) {
        continue;
      }
      console.error("Gemini server error:", status || err?.message || "Unknown error");
      return res.status(status === 429 ? 429 : 502).json({
        error:
          status === 429
            ? "AI service rate limit exceeded. Please try again shortly."
            : "AI analysis failed. Please try again.",
      });
    }
  }
}
