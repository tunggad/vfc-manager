import "server-only";
import { artPrompt, imageFromCompletion, LOVE_SYSTEM_PROMPT, parseLoveAnswer } from "@/domain/cardArt";
import type { Jersey } from "@/domain/jersey";

/**
 * OpenRouter access, configured only by environment variables (never in the repo or the DB):
 *   OPENROUTER_API_KEY      – turns the AI on
 *   OPENROUTER_IMAGE_MODEL  – model that draws the card portrait (default below)
 *   OPENROUTER_TEXT_MODEL   – model that reads "who I love" (default below)
 *   OPENROUTER_BASE_URL     – optional, default https://openrouter.ai/api/v1
 * Set them per environment in .env.development.local / .env.production.local or the server's
 * environment. The key is only read here, on the server.
 */
// strongest at keeping the person recognisable; cheaper: google/gemini-3.1-flash-image
const DEFAULT_IMAGE_MODEL = "google/gemini-3-pro-image";
const DEFAULT_TEXT_MODEL = "google/gemini-2.5-flash";

function config() {
  const key = process.env.OPENROUTER_API_KEY?.trim() || null;
  const pick = (v: string | undefined, d: string) => (v?.trim() === "off" ? null : v?.trim() || d);
  return {
    key,
    baseUrl: (process.env.OPENROUTER_BASE_URL?.trim() || "https://openrouter.ai/api/v1").replace(/\/$/, ""),
    imageModel: key ? pick(process.env.OPENROUTER_IMAGE_MODEL, DEFAULT_IMAGE_MODEL) : null,
    textModel: key ? pick(process.env.OPENROUTER_TEXT_MODEL, DEFAULT_TEXT_MODEL) : null,
  };
}

/** What is switched on (no secrets). */
export function aiStatus() {
  const c = config();
  return { image: !!c.imageModel, text: !!c.textModel, imageModel: c.imageModel, textModel: c.textModel };
}

async function complete(body: Record<string, unknown>, timeoutMs: number): Promise<unknown> {
  const c = config();
  if (!c.key) throw new Error("AI not configured");
  const res = await fetch(`${c.baseUrl}/chat/completions`, {
    method: "POST",
    headers: { Authorization: `Bearer ${c.key}`, "Content-Type": "application/json", "X-Title": "VFC Manager" },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(timeoutMs),
  });
  if (!res.ok) {
    // never log the key or the request; the status and a short error text are enough
    const text = (await res.text().catch(() => "")).slice(0, 300);
    throw new Error(`OpenRouter ${res.status}: ${text}`);
  }
  return res.json();
}

/** Reads the jersey from a "who I love" text; null when nothing is recognised or the AI is off. */
export async function readLoveWithAi(text: string): Promise<Jersey | null> {
  const model = config().textModel;
  if (!model) return null;
  try {
    const json = (await complete(
      {
        model,
        temperature: 0,
        response_format: { type: "json_object" },
        messages: [
          { role: "system", content: LOVE_SYSTEM_PROMPT },
          { role: "user", content: text },
        ],
      },
      30_000,
    )) as { choices?: { message?: { content?: unknown } }[] };
    const content = json.choices?.[0]?.message?.content;
    return typeof content === "string" ? parseLoveAnswer(content) : null;
  } catch (e) {
    console.warn("[ai] love text:", (e as Error).message);
    return null;
  }
}

/** Draws the card portrait from the face photo (JPEG) in the jersey. Throws when it fails. */
export async function drawPortrait(photo: Buffer, jersey: Jersey, wish?: string | null): Promise<Buffer> {
  const model = config().imageModel;
  if (!model) throw new Error("AI image model not configured");
  const json = await complete(
    {
      model,
      modalities: ["image", "text"],
      image_config: { aspect_ratio: "1:1" },
      messages: [
        {
          role: "user",
          content: [
            { type: "text", text: artPrompt(jersey, wish) },
            { type: "image_url", image_url: { url: `data:image/jpeg;base64,${photo.toString("base64")}` } },
          ],
        },
      ],
    },
    150_000,
  );
  const img = imageFromCompletion(json);
  if (!img) throw new Error("no image in the answer");
  return img.data;
}
