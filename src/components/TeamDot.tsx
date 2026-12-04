import type { TeamColor } from "@/db/schema";
import { COLOR_STYLE } from "./teamColors";

/** Small round swatch in a team's color. */
export function TeamDot({ color, className = "" }: { color: TeamColor; className?: string }) {
  return <span className={`inline-block h-3 w-3 shrink-0 rounded-full border-2 ${COLOR_STYLE[color].swatch} ${className}`} aria-hidden />;
}
