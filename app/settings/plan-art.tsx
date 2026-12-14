import { useId } from "react";

// The same isometric tile forms a personal stack, a connected studio and a cluster.
export function PlanArt({ kind }: { kind: "solo" | "studio" | "scale" }) {
  const id = useId();
  const paint = (key: string) => "url(#" + id + key + ")";
  const face = "M-48 -3 L-6 -24 Q0 -27 6 -24 L48 -3 Q54 0 48 3 L6 24 Q0 27 -6 24 L-48 3 Q-54 0 -48 -3Z";

  function stack(x: number, y: number, scale: number, count: number, mark = false) {
    return <g transform={`translate(${x} ${y}) scale(${scale})`}>
      <path d={face} fill="currentColor" opacity=".18" transform="translate(0 18) scale(1.09)" />
      {Array.from({ length: count }, (_, index) => <g key={index} transform={`translate(0 ${-index * 14})`}>
        <path d="M-51 0V9 Q-51 11 -48 12 L-6 33 Q0 36 6 33 L48 12 Q51 11 51 9V0 Z"
          fill={paint("edge")} stroke="var(--pc-glow)" strokeWidth=".65" />
        <path d={face} fill={paint(index === count - 1 ? "top" : "layer")} stroke="var(--pc-glow)" strokeWidth="1" />
        <path d="M-45 8L-19 21M20 20L33 13.5" fill="none" stroke="var(--pc-glow)" opacity=".65" />
        <path d="M-44 6L-12 -10L13 20L6 24Q0 27 -6 24Z" fill="#fff" opacity=".09" />
        <circle cx="39" cy="12" r="1.2" fill="var(--pc-glow)" />
        <circle cx="43" cy="10" r="1.2" fill="var(--pc-glow)" />
      </g>)}
      {mark && <g transform={`translate(0 ${-(count - 1) * 14}) matrix(.68 .34 -.68 .34 0 0)`}>
        <path d="M-17 -7L-26 0 -17 7M17 -7L26 0 17 7" stroke="#fff" strokeWidth="4.5" strokeLinecap="round" strokeLinejoin="round" fill="none" />
        <path d="M2 -17H11L-3 17H-12Z" fill="#fff" />
      </g>}
    </g>;
  }

  return <div className="pc-art" aria-hidden="true">
    <svg viewBox="0 0 320 138" fill="none" focusable="false">
      <defs>
        <linearGradient id={id + "top"} x2=".86" y2="1">
          <stop stopColor="var(--pc-glow)" />
          <stop offset=".5" stopColor="currentColor" />
          <stop offset="1" stopColor="var(--pc-ink)" />
        </linearGradient>
        <linearGradient id={id + "layer"} x2=".5" y2="1">
          <stop stopColor="var(--pc-ink)" />
          <stop offset="1" stopColor="currentColor" />
        </linearGradient>
        <linearGradient id={id + "edge"}>
          <stop stopColor="currentColor" />
          <stop offset=".08" stopColor="var(--pc-ink)" />
          <stop offset=".48" stopColor="currentColor" />
          <stop offset=".5" stopColor="var(--pc-glow)" />
          <stop offset=".53" stopColor="var(--pc-ink)" />
          <stop offset="1" stopColor="currentColor" />
        </linearGradient>
        <pattern id={id + "grid"} width="56" height="28" patternUnits="userSpaceOnUse">
          <path d="M0 0L56 28M56 0L0 28" stroke="currentColor" strokeWidth=".7" opacity=".28" />
        </pattern>
      </defs>
      <rect x="-200" y="-200" width="720" height="538" fill={paint("grid")} />
      <g stroke="currentColor" strokeWidth="1.1">
        <path d="M-5 30L84 74 45 93M45 93L80 111 154 74 244 119 281 100M192 62L255 31 286 46 345 17" opacity=".65" strokeDasharray="3 4" />
        <path d="M112 56L58 29 0 58M206 98L292 55 337 78" opacity=".45" />
        <g fill="var(--pc-glow)"><circle cx="45" cy="93" r="2.5"/><circle cx="255" cy="31" r="2.5"/><circle cx="292" cy="55" r="2"/></g>
        <path d="M76 36h8m-4 -4v8M244 99h8m-4 -4v8M269 74h6m-3 -3v6M101 115h6m-3 -3v6" />
      </g>
      {kind === "solo" && stack(160, 80, 1.13, 3, true)}
      {kind === "studio" && <>
        <path d="M104 88L160 116L216 88M104 75L160 47 216 75" stroke="var(--pc-glow)" strokeWidth="1.5"/>
        <circle cx="160" cy="116" r="3" fill="var(--pc-glow)" />
        {stack(160, 47, .74, 2, true)}
        {stack(109, 82, .74, 2)}
        {stack(211, 82, .74, 2)}
      </>}
      {kind === "scale" && <>
        {stack(160, 60, .72, 4, true)}
        {stack(116, 82, .72, 3)}
        {stack(204, 82, .72, 5)}
        {stack(160, 104, .72, 2)}
      </>}
    </svg>
  </div>;
}
