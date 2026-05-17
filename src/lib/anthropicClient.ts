/**
 * ANTHROPIC CLIENT — meal macro estimation
 * =========================================
 *
 * Single-purpose: take a natural-language meal description, return
 * estimated macros via Claude. Pure function, no React, no DB.
 *
 * The browser calls Anthropic's API directly. The user's API key is
 * stored in localStorage (read at call time by the caller and passed
 * in here). Claude requires the special header
 * `anthropic-dangerous-direct-browser-access: true` to allow CORS
 * requests from a browser, which acknowledges that you understand
 * direct browser calls expose your API key over network requests.
 *
 * For a portfolio demo with each user using their own key: fine.
 * For a real product: proxy through a server you control. The cost
 * of the proxy is small; the cost of leaked keys is large.
 *
 * COST: ~$0.0006 per call using Haiku 4.5 (Oct 2025 pricing: $1/M
 * input, $5/M output). ~150 input tokens, ~80 output tokens per call.
 * A user could log 1000 meals for about $0.60.
 */

export interface MealEstimate {
  /** Best-effort total calories */
  caloriesKcal: number;
  /** Protein in grams */
  proteinG: number;
  /** Carbs in grams */
  carbsG: number;
  /** Fat in grams */
  fatG: number;
  /** Itemized breakdown — what the AI thought was in the meal */
  foodItems: string[];
  /** AI-suggested category, if it could infer one */
  suggestedCategory?: 'breakfast' | 'lunch' | 'dinner' | 'snack';
  /** AI's confidence note — usually a short string about portion uncertainty */
  notes?: string;
}

export class MacroEstimateError extends Error {
  constructor(message: string, public readonly kind: 'auth' | 'network' | 'parse' | 'rate_limit' | 'unknown') {
    super(message);
    this.name = 'MacroEstimateError';
  }
}

const SYSTEM_PROMPT = `You are a nutrition estimation assistant. Given a meal description, return ONLY a JSON object with estimated macros. No prose, no markdown, no preamble.

Schema:
{
  "caloriesKcal": number,
  "proteinG": number,
  "carbsG": number,
  "fatG": number,
  "foodItems": string[],
  "suggestedCategory": "breakfast" | "lunch" | "dinner" | "snack",
  "notes": string
}

Rules:
- Numbers should be reasonable estimates for typical portions if unspecified.
- foodItems: 1-5 items, each a short phrase ("grilled chicken breast", "white rice").
- suggestedCategory: infer from meal context (eggs/oatmeal=breakfast, sandwich=lunch, etc).
- notes: 1 short sentence flagging portion uncertainty if relevant. Keep under 100 chars.

Examples:

Input: "grilled chicken breast with white rice and broccoli"
Output: {"caloriesKcal":520,"proteinG":48,"carbsG":55,"fatG":8,"foodItems":["grilled chicken breast","white rice","steamed broccoli"],"suggestedCategory":"dinner","notes":"Assumes 6oz chicken and 1 cup cooked rice"}

Input: "two scrambled eggs with toast and butter"
Output: {"caloriesKcal":380,"proteinG":18,"carbsG":28,"fatG":22,"foodItems":["scrambled eggs (2)","toast","butter"],"suggestedCategory":"breakfast","notes":"Standard portion estimates"}

Input: "protein shake"
Output: {"caloriesKcal":160,"proteinG":25,"carbsG":8,"fatG":3,"foodItems":["whey protein shake"],"suggestedCategory":"snack","notes":"Single scoop with water assumed"}`;

/**
 * Call Claude to estimate macros for a meal description.
 * Throws MacroEstimateError on any failure. Caller decides UX.
 */
export async function estimateMacros(
  description: string,
  apiKey: string
): Promise<MealEstimate> {
  if (!apiKey || !apiKey.startsWith('sk-ant-')) {
    throw new MacroEstimateError(
      'API key is missing or doesn\'t look like an Anthropic key (should start with sk-ant-)',
      'auth'
    );
  }
  if (!description.trim()) {
    throw new MacroEstimateError('Meal description is empty', 'parse');
  }

  let response: Response;
  try {
    response = await fetch('https://api.anthropic.com/v1/messages', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-api-key': apiKey,
        'anthropic-version': '2023-06-01',
        // Required for direct browser → Anthropic calls. Acknowledges
        // that the user understands the security implications.
        'anthropic-dangerous-direct-browser-access': 'true',
      },
      body: JSON.stringify({
        model: 'claude-haiku-4-5',
        max_tokens: 300,
        system: SYSTEM_PROMPT,
        messages: [{ role: 'user', content: description.trim() }],
      }),
    });
  } catch (err) {
    throw new MacroEstimateError(
      'Network error reaching api.anthropic.com. Check your connection.',
      'network'
    );
  }

  if (!response.ok) {
    if (response.status === 401) {
      throw new MacroEstimateError('API key was rejected. Verify it in Settings.', 'auth');
    }
    if (response.status === 429) {
      throw new MacroEstimateError('Rate limited by Anthropic. Wait a minute and retry.', 'rate_limit');
    }
    const errBody = await response.text().catch(() => '');
    throw new MacroEstimateError(
      `API error ${response.status}: ${errBody.slice(0, 200) || 'unknown'}`,
      'unknown'
    );
  }

  let data: unknown;
  try {
    data = await response.json();
  } catch {
    throw new MacroEstimateError('Anthropic returned invalid JSON', 'parse');
  }

  // Anthropic response shape: { content: [{ type: 'text', text: '<json>' }], ... }
  const text = (data as { content?: Array<{ type?: string; text?: string }> })
    .content?.find((c) => c.type === 'text')?.text;
  if (!text) {
    throw new MacroEstimateError('No text content in Anthropic response', 'parse');
  }

  // The model SHOULD return pure JSON. Defensive parsing in case it
  // wraps in markdown fences anyway.
  const cleaned = text
    .trim()
    .replace(/^```(?:json)?\s*/i, '')
    .replace(/\s*```$/i, '');

  let parsed: unknown;
  try {
    parsed = JSON.parse(cleaned);
  } catch {
    throw new MacroEstimateError(
      'Couldn\'t parse the macro estimate. Try rephrasing your meal description.',
      'parse'
    );
  }

  return normalizeEstimate(parsed);
}

/**
 * Coerce any object-shaped response into a valid MealEstimate.
 * Defensive against the model returning slightly off-shape data.
 */
function normalizeEstimate(raw: unknown): MealEstimate {
  if (!raw || typeof raw !== 'object') {
    throw new MacroEstimateError('Macro estimate had wrong shape', 'parse');
  }
  const obj = raw as Record<string, unknown>;

  const num = (key: string, fallback = 0): number => {
    const v = obj[key];
    if (typeof v === 'number' && Number.isFinite(v) && v >= 0) return Math.round(v);
    if (typeof v === 'string') {
      const parsed = parseFloat(v);
      if (Number.isFinite(parsed) && parsed >= 0) return Math.round(parsed);
    }
    return fallback;
  };

  const items = Array.isArray(obj.foodItems)
    ? obj.foodItems.filter((i) => typeof i === 'string').slice(0, 5)
    : [];

  const cat = obj.suggestedCategory;
  const validCat =
    cat === 'breakfast' || cat === 'lunch' || cat === 'dinner' || cat === 'snack'
      ? cat
      : undefined;

  return {
    caloriesKcal: num('caloriesKcal'),
    proteinG: num('proteinG'),
    carbsG: num('carbsG'),
    fatG: num('fatG'),
    foodItems: items as string[],
    suggestedCategory: validCat,
    notes: typeof obj.notes === 'string' ? obj.notes.slice(0, 200) : undefined,
  };
}
