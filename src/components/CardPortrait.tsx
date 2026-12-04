import { luminance, type Jersey } from "@/domain/jersey";

export function initials(name: string) {
  return name.split(/\s+/).filter(Boolean).slice(-2).map((w) => w[0]!.toUpperCase()).join("");
}

const FADE_BOTTOM = { maskImage: "linear-gradient(to bottom, black 78%, transparent)" };
const FADE_LEFT = {
  maskImage: "linear-gradient(to right, transparent, black 22%), linear-gradient(to bottom, black 80%, transparent)",
  maskComposite: "intersect",
  WebkitMaskComposite: "source-in",
};

const TORSO = "M50 61 L37 59 C25 62 15 69 10 81 L5 100 L95 100 L90 81 C85 69 75 62 63 59 Z";

function Pattern({ j }: { j: Jersey }) {
  const c = j.secondary;
  switch (j.pattern) {
    case "stripes":
      return <>{[2, 16, 30, 44, 58, 72, 86].map((x) => <rect key={x} x={x} y={55} width={7} height={45} fill={c} />)}</>;
    case "hoops":
      return <>{[64, 74, 84, 94].map((y) => <rect key={y} x={0} y={y} width={100} height={5} fill={c} />)}</>;
    case "halves":
      return <rect x={50} y={55} width={50} height={45} fill={c} />;
    case "sash":
      return <path d="M18 58 L32 58 L88 100 L68 100 Z" fill={c} />;
    case "sleeves":
      return (
        <>
          <rect x={0} y={55} width={23} height={45} fill={c} />
          <rect x={77} y={55} width={23} height={45} fill={c} />
        </>
      );
    case "band":
      return <rect x={0} y={74} width={100} height={8} fill={c} />;
    case "checks":
      return (
        <>
          {Array.from({ length: 50 }, (_, i) => {
            const x = (i % 10) * 10;
            const y = 55 + Math.floor(i / 10) * 9;
            return (i + Math.floor(i / 10)) % 2 ? <rect key={i} x={x} y={y} width={10} height={9} fill={c} /> : null;
          })}
        </>
      );
    default:
      return <rect x={0} y={97} width={100} height={3} fill={c} />;
  }
}

/**
 * Head and shoulders for a player card (M8): the AI portrait if there is one, otherwise the
 * member's face over a drawn jersey (or a silhouette without a photo).
 * @param uid unique per card on a page (for SVG clip ids)
 */
export function CardPortrait({
  uid,
  name,
  jersey,
  avatarUrl,
  artUrl,
  shade,
  number = true,
  fade = "bottom",
}: {
  /** How the AI portrait blends into the card: at the bottom, or at the left and bottom. */
  fade?: "bottom" | "left";
  uid: string;
  name: string;
  jersey: Jersey;
  avatarUrl: string | null;
  artUrl: string | null;
  /** Head color without a photo. */
  shade: string;
  /** Show the jersey number (off on very small cards). */
  number?: boolean;
}) {
  if (artUrl) {
    return (
      // eslint-disable-next-line @next/next/no-img-element
      <img
        src={artUrl}
        alt=""
        className="h-full w-full object-cover object-top"
        style={fade === "left" ? FADE_LEFT : FADE_BOTTOM}
        draggable={false}
      />
    );
  }
  const torso = `t-${uid}`;
  const face = `f-${uid}`;
  const ink = luminance(jersey.primary) > 0.45 ? "#111111" : "#ffffff";
  return (
    <svg viewBox="0 0 100 100" className="h-full w-full" aria-hidden>
      <defs>
        <clipPath id={torso}>
          <path d={TORSO} />
        </clipPath>
        <clipPath id={face}>
          <ellipse cx={50} cy={36} rx={19} ry={23.5} />
        </clipPath>
      </defs>
      <g clipPath={`url(#${torso})`}>
        <rect x={0} y={55} width={100} height={45} fill={jersey.primary} />
        <Pattern j={jersey} />
        <path d={TORSO} fill="none" stroke="rgba(0,0,0,.25)" strokeWidth={1.2} />
      </g>
      <path d="M41 59.5 L50 69 L59 59.5" fill="none" stroke={jersey.secondary} strokeWidth={3} strokeLinejoin="round" />
      {number && jersey.number !== null && (
        <text x={50} y={93} textAnchor="middle" fontSize={15} fontWeight={900} fill={ink} stroke={ink === "#111111" ? "#ffffff" : "#000000"} strokeOpacity={0.35} strokeWidth={0.8} paintOrder="stroke">
          {jersey.number}
        </text>
      )}
      {avatarUrl ? (
        <>
          <image href={avatarUrl} x={28} y={9} width={44} height={56} preserveAspectRatio="xMidYMid slice" clipPath={`url(#${face})`} />
          <ellipse cx={50} cy={36} rx={19} ry={23.5} fill="none" stroke="rgba(255,255,255,.55)" strokeWidth={1} />
        </>
      ) : (
        <>
          <circle cx={50} cy={36} r={20} fill={shade} />
          <text x={50} y={42} textAnchor="middle" fontSize={16} fontWeight={800} fill="rgba(255,255,255,.85)">
            {initials(name)}
          </text>
        </>
      )}
    </svg>
  );
}
