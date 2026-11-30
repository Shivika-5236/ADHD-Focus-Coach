import { GoogleGenAI, GenerateContentParameters, GenerateContentResponse } from '@google/genai';

const FALLBACK_MODELS = [
  'gemini-3-flash-preview',
  'gemini-3.1-flash-lite',
  'gemini-2.5-flash',
];

const RETRYABLE_STATUSES = new Set([404, 429, 503]);

/**
 * Calls Gemini generateContent with automatic fallback across available models
 * when a model hits quota limits (429), is unavailable (404), or is overloaded (503).
 */
export async function generateContentWithFallback(
  params: Omit<GenerateContentParameters, 'model'>
): Promise<GenerateContentResponse> {
  const ai = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY });
  let lastError: unknown;

  for (const model of FALLBACK_MODELS) {
    try {
      return await ai.models.generateContent({ ...params, model });
    } catch (err: any) {
      lastError = err;
      const status = err?.status ?? err?.error?.code;
      if (RETRYABLE_STATUSES.has(status)) {
        console.warn(`Gemini model "${model}" failed with status ${status}, trying next fallback...`);
        continue;
      }
      throw err;
    }
  }

  throw lastError;
}
