/**
 * Prompts and answer parsing for the AI card portrait (M8). Pure code: the HTTP calls live in
 * server/ai.ts. No crests, logos or sponsor names are asked for — only colors and patterns.
 */
import { PATTERNS, readJersey, type Jersey } from "./jersey";

export const LOVE_SYSTEM_PROMPT = `You map a football fan's short free text (Vietnamese, German or English) to the football jersey they love.
Answer with JSON only, no other text:
{"kind":"club"|"nation"|"player"|"none","label":string,"primary":"#rrggbb","secondary":"#rrggbb","pattern":${PATTERNS.map((p) => `"${p}"`).join("|")},"number":integer|null}
- label: short, e.g. "Sevilla", "Argentina" or "Messi · Argentina" for a footballer (footballer · team).
- For a footballer use the home kit of the team the text mentions, else the team they are best known for today, and their shirt number.
- primary = main shirt color, secondary = second color of the home kit; pattern describes the shirt.
- kind "none" when the text names no real footballer, club or national team.`;

const PATTERN_TEXT: Record<Jersey["pattern"], string> = {
  solid: "a plain shirt in the main color with trim in the second color",
  stripes: "vertical stripes in the two colors",
  hoops: "horizontal hoops in the two colors",
  halves: "a shirt split vertically in two halves, one per color",
  sash: "a diagonal sash in the second color",
  sleeves: "a body in the main color with sleeves in the second color",
  band: "a horizontal chest band in the second color",
  checks: "a checkerboard of the two colors",
};

/** Instruction for the image model; the member's face photo is sent with it. */
export function artPrompt(j: Jersey): string {
  const kit =
    j.kind === "vfc"
      ? "the kit of the amateur club VFC"
      : `a jersey in the colors of the ${j.kind === "nation" ? "national team" : j.kind === "player" ? "team of" : "club"} ${j.label}`;
  return [
    "Create a portrait for a football trading card in the style of an eFootball / FIFA Ultimate Team player card.",
    "Use the face of the person in the attached photo: keep their facial features, skin tone, hair and age so friends recognise them. Do not beautify or change ethnicity.",
    `Head and shoulders, facing the camera, slight confident smile, wearing ${kit}: main color ${j.primary}, second color ${j.secondary}, ${PATTERN_TEXT[j.pattern]}${
      j.number ? `, number ${j.number} on the chest` : ""
    }.`,
    "Absolutely no crests, logos, badges, sponsor names, brand marks, letters or text anywhere in the image.",
    "Professional studio lighting, plain dark gradient background, sharp focus, square image, the head in the upper middle third.",
  ].join("\n");
}

/** Parses the JSON a text model answered (tolerates ```json fences and text around it). */
export function parseLoveAnswer(content: string): Jersey | null {
  const start = content.indexOf("{");
  const end = content.lastIndexOf("}");
  if (start < 0 || end <= start) return null;
  try {
    return readJersey(JSON.parse(content.slice(start, end + 1)));
  } catch {
    return null;
  }
}

/** First image of an OpenRouter chat completion (data URL), as bytes; null when none. */
export function imageFromCompletion(json: unknown): { mime: string; data: Buffer } | null {
  const msg = (json as { choices?: { message?: { images?: unknown[]; content?: unknown } }[] })?.choices?.[0]?.message;
  const urls: string[] = [];
  for (const img of msg?.images ?? []) {
    const u = (img as { image_url?: { url?: unknown } })?.image_url?.url;
    if (typeof u === "string") urls.push(u);
  }
  if (Array.isArray(msg?.content)) {
    for (const part of msg.content) {
      const u = (part as { image_url?: { url?: unknown } })?.image_url?.url;
      if (typeof u === "string") urls.push(u);
    }
  }
  for (const u of urls) {
    const m = /^data:(image\/(?:png|jpeg|webp));base64,([A-Za-z0-9+/=\s]+)$/.exec(u);
    if (m) return { mime: m[1], data: Buffer.from(m[2], "base64") };
  }
  return null;
}
