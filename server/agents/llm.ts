/**
 * Language-model adapter. The rest of the app depends only on `LlmClient`, so the
 * provider can be swapped without touching business logic.
 */

export interface ChatTurn {
  role: 'user' | 'assistant';
  text: string;
}

export interface ComposeRequest {
  system: string;
  /** Verified context, serialised as JSON. Treated as data by the model. */
  context: string;
  question: string;
  history: ChatTurn[];
}

export interface ComposeOutput {
  answer: string;
  followUps: string[];
}

export interface LlmClient {
  readonly name: string;
  compose(req: ComposeRequest): Promise<ComposeOutput>;
}

const RESPONSE_SCHEMA = {
  type: 'OBJECT',
  properties: {
    answer: { type: 'STRING', description: 'Answer in plain language, 60-160 words.' },
    followUps: { type: 'ARRAY', items: { type: 'STRING' }, description: 'Up to 3 short follow-up questions.' },
  },
  required: ['answer', 'followUps'],
} as const;

export class GeminiClient implements LlmClient {
  readonly name = 'gemini';
  private readonly apiKey: string;
  private readonly model: string;
  private readonly fetchImpl: typeof fetch;

  constructor(apiKey: string, model: string, fetchImpl: typeof fetch = fetch) {
    this.apiKey = apiKey;
    this.model = model;
    this.fetchImpl = fetchImpl;
  }

  async compose(req: ComposeRequest): Promise<ComposeOutput> {
    const contents = [
      ...req.history.map((turn) => ({ role: turn.role === 'assistant' ? 'model' : 'user', parts: [{ text: turn.text }] })),
      {
        role: 'user',
        parts: [
          {
            text:
              `<verified_context>\n${req.context}\n</verified_context>\n\n` +
              `<user_question>\n${req.question}\n</user_question>`,
          },
        ],
      },
    ];

    const res = await this.fetchImpl(
      `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(this.model)}:generateContent`,
      {
        method: 'POST',
        headers: { 'content-type': 'application/json', 'x-goog-api-key': this.apiKey },
        signal: AbortSignal.timeout(15_000),
        body: JSON.stringify({
          systemInstruction: { parts: [{ text: req.system }] },
          contents,
          generationConfig: {
            temperature: 0.3,
            maxOutputTokens: 700,
            responseMimeType: 'application/json',
            responseSchema: RESPONSE_SCHEMA,
            thinkingConfig: { thinkingBudget: 0 },
          },
        }),
      },
    );
    if (!res.ok) throw new Error(`Gemini responded ${res.status}`);
    const data = (await res.json()) as { candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }> };
    const raw = data.candidates?.[0]?.content?.parts?.map((p) => p.text ?? '').join('') ?? '';
    const parsed = JSON.parse(raw) as Partial<ComposeOutput>;
    if (typeof parsed.answer !== 'string' || !parsed.answer.trim()) throw new Error('Gemini returned no answer');
    return {
      answer: parsed.answer.trim().slice(0, 2000),
      followUps: Array.isArray(parsed.followUps)
        ? parsed.followUps.filter((f): f is string => typeof f === 'string').map((f) => f.slice(0, 140)).slice(0, 3)
        : [],
    };
  }
}
