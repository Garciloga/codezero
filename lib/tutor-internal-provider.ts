import { extractTutorAnswer, TUTOR_LIMITS, type buildTutorDraft } from "./tutor-context.ts";
import type { InternalTutorConfig } from "./tutor-internal-policy.ts";
import { INTERNAL_TUTOR_MAX_OUTPUT_TOKENS } from "./tutor-internal-policy.ts";

export type TutorProviderResult = { status: "complete"; answer: string } | {
  status: "rate_limited" | "provider_unavailable" | "invalid_response";
  answer: null;
};
type CanonicalTutorDraft = ReturnType<typeof buildTutorDraft>;

function extractGeminiAnswer(raw: unknown): TutorProviderResult {
  if (!raw || typeof raw !== "object") return {status:"invalid_response",answer:null};
  const data = raw as Record<string,unknown>;
  const candidates = data.candidates;
  if (!Array.isArray(candidates) || candidates.length !== 1) return {status:"invalid_response",answer:null};
  const candidate = candidates[0] as Record<string,unknown>;
  if (candidate.finishReason !== "STOP") return {status:"invalid_response",answer:null};
  const content = candidate.content as Record<string,unknown> | undefined;
  if (!content || !Array.isArray(content.parts) || content.parts.length > 12) return {status:"invalid_response",answer:null};
  const texts = content.parts.map(p => (p && typeof p === "object" && typeof p.text === "string") ? p.text as string : null);
  if (texts.some(t => t === null)) return {status:"invalid_response",answer:null};
  const answer = texts.join("\n").trim();
  return answer.length > 0 && answer.length <= TUTOR_LIMITS.answer
    ? {status:"complete",answer}
    : {status:"invalid_response",answer:null};
}

export function providerPayload(draft: CanonicalTutorDraft, config: Pick<InternalTutorConfig,"provider"|"model">) {
  const input = draft.input[0]?.content[0]?.text;
  if (!input || !draft.instructions) throw Error("INVALID_TUTOR_DRAFT");
  if (config.provider === "gemini") {
    return {
      systemInstruction:{parts:[{text:draft.instructions}]},
      contents:[{role:"user",parts:[{text:input}]}],
      generationConfig:{maxOutputTokens:INTERNAL_TUTOR_MAX_OUTPUT_TOKENS}
    };
  }
  return {
    ...draft, model:config.model,
    max_output_tokens:INTERNAL_TUTOR_MAX_OUTPUT_TOKENS
  };
}

/** No retries, no logging prompts/keys, no fallback to a paid provider. */
export async function callInternalTutorProvider(
  draft: CanonicalTutorDraft, config: InternalTutorConfig,
  options: { fetcher?: typeof fetch; signal?: AbortSignal }={}
): Promise<TutorProviderResult> {
  if (!/^[a-zA-Z0-9_.-]{3,80}$/.test(config.model)) return {status:"provider_unavailable",answer:null};
  const gemini = config.provider === "gemini";
  const url = gemini
    ? "https://generativelanguage.googleapis.com/v1beta/models/" + encodeURIComponent(config.model) + ":generateContent"
    : "https://api.openai.com/v1/responses";
  const headers: Record<string,string> = {
    "Content-Type":"application/json",
    ...(gemini ? {"x-goog-api-key":config.apiKey} : {"Authorization":"Bearer " + config.apiKey})
  };
  try {
    const response = await (options.fetcher??fetch)(url,{
      method:"POST",headers,body:JSON.stringify(providerPayload(draft,config)),
      signal:options.signal
    });
    if (response.status===429) return {status:"rate_limited",answer:null};
    if (!response.ok) return {status:"provider_unavailable",answer:null};
    // Fail closed for malformed, too long or blocked responses.
    const raw:unknown = await response.json();
    if (gemini) return extractGeminiAnswer(raw);
    const result = extractTutorAnswer(raw);
    return result.status==="complete" ? result : {status:"invalid_response",answer:null};
  } catch {
    return {status:"provider_unavailable",answer:null};
  }
}
