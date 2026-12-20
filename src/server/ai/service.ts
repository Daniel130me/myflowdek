import { generateChat } from "./client";

import { buildAiMessages } from "./prompts";
import type { AiRequest } from "./schemas";

export async function generateAiResponse(request: AiRequest) {
  const { systemPrompt, userPrompt } = buildAiMessages(request);

  if (!userPrompt.trim()) {
    throw new Error("Insufficient context to generate a response.");
  }

  const reply = await generateChat({ system: systemPrompt, user: userPrompt });
  return reply || "I was unable to generate a response. Please try again.";
}
