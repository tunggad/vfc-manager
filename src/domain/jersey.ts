/**
 * Jerseys for player cards (M8). A member writes which footballer, club or nation they love;
 * the card shows them in that jersey. Without a text: the VFC kit (white/black or red/black).
 *
 * Colors and patterns are generic (no crests, no sponsors). A small built-in catalog covers
 * popular names so the app works without an AI key; with a key an AI model reads the text.
 */

export const PATTERNS = ["solid", "stripes", "hoops", "halves", "sash", "sleeves", "band", "checks"] as const;
export type Pattern = (typeof PATTERNS)[number];
export type JerseyKind = "club" | "nation" | "player" | "vfc";

export type Jersey = {
  kind: JerseyKind;
  /** What the card says, e.g. "Argentina" or "Messi · Argentina". */
  label: string;
  primary: string;
  secondary: string;
  pattern: Pattern;
  /** Number printed on the jersey (the footballer's), or null. */
  number: number | null;
};

export const VFC_KITS = {
  white: { kind: "vfc", label: "VFC", primary: "#ffffff", secondary: "#111111", pattern: "sleeves", number: null },
  red: { kind: "vfc", label: "VFC", primary: "#d7141a", secondary: "#111111", pattern: "stripes", number: null },
} as const satisfies Record<string, Jersey>;
export type VfcKit = keyof typeof VFC_KITS;
export const VFC_KIT_IDS = Object.keys(VFC_KITS) as VfcKit[];

type Team = { name: string; aliases: string[]; primary: string; secondary: string; pattern: Pattern; kind: "club" | "nation" };
const team = (kind: Team["kind"], name: string, primary: string, secondary: string, pattern: Pattern, ...aliases: string[]): Team => ({
  kind,
  name,
  primary,
  secondary,
  pattern,
  aliases: [name, ...aliases],
});

export const TEAMS: Team[] = [
  // clubs
  team("club", "Real Madrid", "#ffffff", "#d4af37", "solid", "real", "real madrid cf", "los blancos"),
  team("club", "Barcelona", "#a50044", "#004d98", "stripes", "barca", "fc barcelona", "barça"),
  team("club", "Atlético Madrid", "#cb3524", "#ffffff", "stripes", "atletico", "atletico madrid", "atleti"),
  team("club", "Manchester United", "#da291c", "#ffffff", "solid", "man united", "man utd", "mu", "manchester utd", "quy do"),
  team("club", "Manchester City", "#6cabdd", "#ffffff", "solid", "man city", "mancity"),
  team("club", "Liverpool", "#c8102e", "#ffffff", "solid", "lfc", "the kop"),
  team("club", "Chelsea", "#034694", "#ffffff", "solid", "cfc"),
  team("club", "Arsenal", "#ef0107", "#ffffff", "sleeves", "phao thu", "gunners"),
  team("club", "Tottenham", "#ffffff", "#132257", "solid", "spurs", "tottenham hotspur"),
  team("club", "Newcastle", "#111111", "#ffffff", "stripes", "newcastle united"),
  team("club", "Bayern München", "#dc052d", "#ffffff", "solid", "bayern", "bayern munich", "fc bayern", "bayern munchen"),
  team("club", "Borussia Dortmund", "#fde100", "#111111", "solid", "dortmund", "bvb"),
  team("club", "Bayer Leverkusen", "#e32221", "#111111", "solid", "leverkusen"),
  team("club", "Eintracht Frankfurt", "#111111", "#e1000f", "solid", "frankfurt", "eintracht"),
  team("club", "VfB Stuttgart", "#ffffff", "#e32219", "band", "stuttgart", "vfb"),
  team("club", "Werder Bremen", "#1d9053", "#ffffff", "solid", "bremen", "werder"),
  team("club", "Schalke 04", "#004d9d", "#ffffff", "solid", "schalke"),
  team("club", "Hamburger SV", "#ffffff", "#0a3f86", "solid", "hsv", "hamburg"),
  team("club", "1. FC Köln", "#ffffff", "#ed1c24", "solid", "koln", "koeln", "fc koln", "cologne"),
  team("club", "Juventus", "#ffffff", "#111111", "stripes", "juve"),
  team("club", "AC Milan", "#fb090b", "#111111", "stripes", "milan", "ac milan"),
  team("club", "Inter", "#0068a8", "#111111", "stripes", "inter milan", "internazionale"),
  team("club", "AS Roma", "#8e1f2f", "#f0bc42", "solid", "roma"),
  team("club", "Napoli", "#12a0d7", "#ffffff", "solid", "ssc napoli"),
  team("club", "Paris Saint-Germain", "#004170", "#da291c", "band", "psg", "paris", "paris sg"),
  team("club", "Ajax", "#ffffff", "#d2122e", "band", "ajax amsterdam"),
  team("club", "Benfica", "#e83030", "#ffffff", "solid", "sl benfica"),
  team("club", "FC Porto", "#003893", "#ffffff", "stripes", "porto"),
  team("club", "Celtic", "#018749", "#ffffff", "hoops", "celtic glasgow"),
  team("club", "Inter Miami", "#f7b5cd", "#231f20", "solid", "miami"),
  team("club", "Al Nassr", "#fcd116", "#0047ab", "solid", "al-nassr", "alnassr"),
  team("club", "Hà Nội FC", "#5b2c83", "#ffffff", "solid", "ha noi fc", "hanoi fc", "clb ha noi"),
  team("club", "Viettel", "#d71920", "#ffffff", "solid", "the cong viettel", "the cong", "viettel fc"),
  team("club", "Hoàng Anh Gia Lai", "#f58220", "#ffffff", "solid", "hagl", "hoang anh gia lai"),
  team("club", "Công An Hà Nội", "#c8102e", "#ffd200", "solid", "cahn", "cong an ha noi"),
  // nations
  team("nation", "Việt Nam", "#da251d", "#ffcd00", "solid", "viet nam", "vietnam", "dtvn", "doi tuyen viet nam", "tuyen viet nam"),
  team("nation", "Deutschland", "#ffffff", "#111111", "solid", "germany", "duc", "doi tuyen duc", "die mannschaft"),
  team("nation", "Brasil", "#ffdc02", "#009c3b", "solid", "brazil", "selecao"),
  team("nation", "Argentina", "#75aadb", "#ffffff", "stripes", "albiceleste"),
  team("nation", "France", "#002395", "#ffffff", "solid", "phap", "les bleus", "frankreich"),
  team("nation", "España", "#c60b1e", "#ffc400", "solid", "spain", "tay ban nha", "espana", "spanien"),
  team("nation", "England", "#ffffff", "#1d2a5b", "solid", "anh", "three lions"),
  team("nation", "Portugal", "#c8102e", "#046a38", "solid", "bo dao nha"),
  team("nation", "Italia", "#0064aa", "#ffffff", "solid", "italy", "y", "azzurri", "italien"),
  team("nation", "Nederland", "#f36c21", "#111111", "solid", "netherlands", "holland", "ha lan", "niederlande"),
  team("nation", "Belgium", "#e30613", "#111111", "solid", "bi", "belgien"),
  team("nation", "Hrvatska", "#e4002b", "#ffffff", "checks", "croatia", "croatia", "kroatien"),
  team("nation", "Japan", "#000080", "#ffffff", "solid", "nhat ban", "nhat"),
  team("nation", "Korea", "#c60c30", "#111111", "solid", "han quoc", "south korea"),
  team("nation", "Uruguay", "#5eb6e4", "#111111", "solid"),
  team("nation", "Mexico", "#006847", "#ffffff", "solid"),
];

type Star = { name: string; aliases: string[]; team: string; number: number };
const star = (name: string, teamName: string, number: number, ...aliases: string[]): Star => ({ name, team: teamName, number, aliases: [name, ...aliases] });

export const STARS: Star[] = [
  star("Messi", "Argentina", 10, "lionel messi", "leo messi"),
  star("Maradona", "Argentina", 10, "diego maradona"),
  star("Ronaldo", "Portugal", 7, "cristiano ronaldo", "cr7", "cristiano"),
  star("Neymar", "Brasil", 10, "neymar jr"),
  star("Ronaldinho", "Brasil", 10),
  star("Pelé", "Brasil", 10, "pele"),
  star("Vinícius Júnior", "Real Madrid", 7, "vinicius", "vini jr", "vinicius junior"),
  star("Bellingham", "Real Madrid", 5, "jude bellingham"),
  star("Modrić", "Hrvatska", 10, "modric", "luka modric"),
  star("Mbappé", "France", 10, "mbappe", "kylian mbappe"),
  star("Zidane", "France", 10, "zinedine zidane", "zizou"),
  star("Griezmann", "Atlético Madrid", 7, "antoine griezmann"),
  star("Haaland", "Manchester City", 9, "erling haaland"),
  star("De Bruyne", "Manchester City", 17, "kevin de bruyne", "kdb"),
  star("Salah", "Liverpool", 11, "mohamed salah", "mo salah"),
  star("Rooney", "Manchester United", 10, "wayne rooney"),
  star("Beckham", "England", 7, "david beckham"),
  star("Kane", "Bayern München", 9, "harry kane"),
  star("Müller", "Bayern München", 25, "muller", "thomas muller", "mueller", "thomas mueller"),
  star("Neuer", "Bayern München", 1, "manuel neuer"),
  star("Musiala", "Deutschland", 10, "jamal musiala"),
  star("Wirtz", "Deutschland", 17, "florian wirtz"),
  star("Kroos", "Deutschland", 8, "toni kroos"),
  star("Yamal", "Barcelona", 10, "lamine yamal"),
  star("Pedri", "Barcelona", 8),
  star("Lewandowski", "Barcelona", 9, "robert lewandowski", "lewy"),
  star("Henry", "Arsenal", 14, "thierry henry"),
  star("Saka", "Arsenal", 7, "bukayo saka"),
  star("Son Heung-min", "Tottenham", 7, "son heung min", "son"),
  star("Maldini", "AC Milan", 3, "paolo maldini"),
  star("Totti", "AS Roma", 10, "francesco totti"),
  star("Quang Hải", "Việt Nam", 19, "quang hai", "nguyen quang hai"),
  star("Công Phượng", "Việt Nam", 10, "cong phuong", "nguyen cong phuong"),
  star("Văn Hậu", "Việt Nam", 5, "van hau", "doan van hau"),
  star("Tiến Linh", "Việt Nam", 22, "tien linh", "nguyen tien linh"),
  star("Xuân Son", "Việt Nam", 12, "xuan son", "nguyen xuan son"),
  star("Hoàng Đức", "Việt Nam", 14, "hoang duc", "nguyen hoang duc"),
];

/** Lower case, no accents, đ → d, only letters/digits separated by single spaces. */
export function normalize(text: string): string {
  return text
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .replace(/đ/gi, "d")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}

const containsWords = (hay: string, needle: string) => needle.length > 0 && ` ${hay} `.includes(` ${needle} `);

const fromTeam = (t: Team, label = t.name, number: number | null = null, kind: JerseyKind = t.kind): Jersey => ({
  kind,
  label,
  primary: t.primary,
  secondary: t.secondary,
  pattern: t.pattern,
  number,
});

/**
 * Finds a footballer, club or nation in a free text (Vietnamese, German or English). The longest
 * matching name wins, so "Inter Miami" beats "Inter". Returns null when nothing matches.
 */
export function matchCatalog(text: string): Jersey | null {
  const hay = normalize(text);
  if (!hay) return null;
  let best: { len: number; jersey: Jersey } | null = null;
  const consider = (alias: string, jersey: () => Jersey | null) => {
    const a = normalize(alias);
    // one- or two-letter aliases (e.g. "y", "bi", "mu") only as the whole text
    if (a.length <= 2 ? hay !== a : !containsWords(hay, a)) return;
    if (!best || a.length > best.len) {
      const j = jersey();
      if (j) best = { len: a.length, jersey: j };
    }
  };
  for (const t of TEAMS) for (const alias of t.aliases) consider(alias, () => fromTeam(t));
  for (const s of STARS) {
    for (const alias of s.aliases) {
      consider(alias, () => {
        const t = TEAMS.find((x) => x.name === s.team);
        return t ? fromTeam(t, `${s.name} · ${t.name}`, s.number, "player") : null;
      });
    }
  }
  return (best as { jersey: Jersey } | null)?.jersey ?? null;
}

const HEX = /^#[0-9a-f]{6}$/i;

/** Checks a jersey read by an AI model; null when it is not usable. */
export function readJersey(raw: unknown): Jersey | null {
  if (!raw || typeof raw !== "object") return null;
  const r = raw as Record<string, unknown>;
  if (r.kind === "none") return null;
  const kind = r.kind === "club" || r.kind === "nation" || r.kind === "player" ? r.kind : null;
  const label = typeof r.label === "string" ? r.label.trim().slice(0, 40) : "";
  const primary = typeof r.primary === "string" && HEX.test(r.primary) ? r.primary.toLowerCase() : null;
  const secondary = typeof r.secondary === "string" && HEX.test(r.secondary) ? r.secondary.toLowerCase() : null;
  const pattern = PATTERNS.includes(r.pattern as Pattern) ? (r.pattern as Pattern) : "solid";
  const number = typeof r.number === "number" && Number.isInteger(r.number) && r.number >= 1 && r.number <= 99 ? r.number : null;
  if (!kind || !label || !primary || !secondary) return null;
  return { kind, label, primary, secondary, pattern, number };
}

/** The jersey to use: the one found for the text, else the chosen VFC kit. */
export const jerseyOrKit = (found: Jersey | null, kit: VfcKit): Jersey => found ?? { ...VFC_KITS[kit] };

/** Relative luminance (0 black … 1 white), to pick a readable number color. */
export function luminance(hex: string): number {
  const c = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).map((v) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
  return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
}
