import type { TeamColor } from "@/db/schema";

/** Same list as TEAM_COLORS in the schema (kept here so client code does not import the DB schema). */
export const COLORS: TeamColor[] = ["green", "white", "black", "blue", "pink", "red", "orange"];

/** Swatch (bg + border) and a contrasting text color for each team color. Full class names for Tailwind. */
export const COLOR_STYLE: Record<TeamColor, { swatch: string; strip: string; text: string }> = {
  green: { swatch: "bg-green-600 border-green-700", strip: "bg-green-600", text: "text-white" },
  white: { swatch: "bg-white border-slate-400", strip: "bg-slate-100 border-b border-slate-300", text: "text-slate-900" },
  black: { swatch: "bg-slate-900 border-slate-900", strip: "bg-slate-900", text: "text-white" },
  blue: { swatch: "bg-blue-600 border-blue-700", strip: "bg-blue-600", text: "text-white" },
  pink: { swatch: "bg-pink-500 border-pink-600", strip: "bg-pink-500", text: "text-white" },
  red: { swatch: "bg-red-600 border-red-700", strip: "bg-red-600", text: "text-white" },
  orange: { swatch: "bg-orange-500 border-orange-600", strip: "bg-orange-500", text: "text-white" },
};
