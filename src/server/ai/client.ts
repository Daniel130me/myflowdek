import { GoogleGenAI } from '@google/genai';

/**
 * Single entry point for text generation.
 *
 * The AI routes used `z-ai-web-dev-sdk`, a development-sandbox SDK that has
 * no credentials in production, so every AI request failed. They now use
 * Gemini, the provider the deployment docs already describe
 * (GEMINI_API_KEY), and the same model as the talent matching helper.
 */

/** Default model; override with GEMINI_MODEL without a code change. */
const DEFAULT_GEMINI_MODEL = 'gemini-2.5-flash';

/** Thrown when no AI provider is configured, so routes can answer 503. */
export class AiNotConfiguredError extends Error {
  constructor() {
    super('AI is not configured on this server');
    this.name = 'AiNotConfiguredError';
  }
}

export interface ChatRequest {
  system: string;
  user: string;
  maxOutputTokens?: number;
  temperature?: number;
}

let cachedClient: GoogleGenAI | null = null;

function getClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) throw new AiNotConfiguredError();
  cachedClient ??= new GoogleGenAI({ apiKey });
  return cachedClient;
}

/** True when an AI provider key is present (lets the UI explain why AI is off). */
export function isAiConfigured(): boolean {
  return Boolean(process.env.GEMINI_API_KEY);
}

/** Generate one reply. Returns '' when the model produced no text. */
export async function generateChat({ system, user, maxOutputTokens = 1024, temperature = 0.7 }: ChatRequest): Promise<string> {
  const response = await getClient().models.generateContent({
    model: process.env.GEMINI_MODEL || DEFAULT_GEMINI_MODEL,
    contents: user,
    config: { systemInstruction: system, maxOutputTokens, temperature },
  });
  return response.text?.trim() ?? '';
}
