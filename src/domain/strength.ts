/**
 * Defensive and offensive strength of a player at a position (1–10), from the combined
 * attribute values. Team strength = sum over the team, scaled to 8 players.
 *
 * Field players:  defense = .50 def. awareness + .25 physical + .15 stamina + .10 speed
 *                 offense = .45 off. awareness + .35 skill + .20 speed
 * Goalkeepers:    defense = .60 gk-skill + .40 def. management
 *                 offense = foot-skill (build-up play)
 */
import type { AttrValues } from "./scoring";
import type { Position } from "./positions";

export type Lines = { def: number; off: number };

const W = {
  fieldDef: { defAware: 0.5, physical: 0.25, stamina: 0.15, speed: 0.1 },
  fieldOff: { offAware: 0.45, skill: 0.35, speed: 0.2 },
  gkDef: { gkSkill: 0.6, defMgmt: 0.4 },
  gkOff: { footSkill: 1 },
} as const;

const to10 = (v5: number) => 1 + (9 * (v5 - 1)) / 4;

function weighted(values: AttrValues, weights: Partial<Record<keyof AttrValues, number>>): number | undefined {
  let sum = 0;
  for (const [attr, w] of Object.entries(weights) as [keyof AttrValues, number][]) {
    const v = values[attr];
    if (v === undefined) return undefined;
    sum += w * v;
  }
  return to10(sum);
}

/** Undefined when an attribute needed for the position is missing. */
export function playerLines(values: AttrValues | undefined, position: Position): Lines | undefined {
  if (!values) return undefined;
  const gk = position === "GK";
  const def = weighted(values, gk ? W.gkDef : W.fieldDef);
  const off = weighted(values, gk ? W.gkOff : W.fieldOff);
  return def === undefined || off === undefined ? undefined : { def, off };
}
