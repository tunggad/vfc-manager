export const POSITIONS = ["GK", "CB", "WING", "DMF", "AMF", "ST"] as const;
export type Position = (typeof POSITIONS)[number];

/** Short label shown on cards and pitches (same in every language). */
export const POSITION_LABEL: Record<Position, string> = {
  GK: "GK",
  CB: "CB",
  WING: "LW/RW",
  DMF: "DMF",
  AMF: "AMF",
  ST: "ST",
};

export const FIELD_ATTRS = ["skill", "speed", "physical", "stamina", "defAware", "offAware"] as const;
/** Goalkeepers are rated only on goalkeeping attributes. */
export const GK_ATTRS = ["gkSkill", "footSkill", "defMgmt"] as const;
export const ALL_ATTRS = [...FIELD_ATTRS, ...GK_ATTRS] as const;

export type FieldAttr = (typeof FIELD_ATTRS)[number];
export type GkAttr = (typeof GK_ATTRS)[number];
export type Attr = (typeof ALL_ATTRS)[number];

export const ATTR_SETS = ["FIELD", "GK"] as const;
export type AttrSet = (typeof ATTR_SETS)[number];

export const attrSetFor = (p: Position): AttrSet => (p === "GK" ? "GK" : "FIELD");
export const attrsOf = (set: AttrSet): readonly Attr[] => (set === "GK" ? GK_ATTRS : FIELD_ATTRS);

/** The attribute sets a player must rate for their (max 2) positions. */
export function requiredSets(positions: readonly Position[]): AttrSet[] {
  return ATTR_SETS.filter((s) => positions.some((p) => attrSetFor(p) === s));
}
