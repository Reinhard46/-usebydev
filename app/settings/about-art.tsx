import { useId } from "react";

export function AboutArt() {
  const id = useId();
  const paint = (name: string) => "url(#" + id + name + ")";
  const tile = "M-119 -4L-10 -49Q0 -53 10 -49L119 -4Q129 0 119 4L10 49Q0 53 -10 49L-119 4Q-129 0 -119 -4Z";

  return <svg className="ub-about-art" viewBox="0 0 500 260" fill="none" aria-hidden="true" focusable="false">
    <defs>
      <linearGradient id={id + "glass"} x1="0" y1="0" x2="1" y2="1">
        <stop stopColor="#83dfff" />
        <stop offset=".34" stopColor="#4084ff" />
        <stop offset=".7" stopColor="#234ffb" />
        <stop offset="1" stopColor="#1434c7" />
      </linearGradient>
      <linearGradient id={id + "edge"}>
        <stop stopColor="#75c9ff" /><stop offset=".07" stopColor="#1458dc" />
        <stop offset=".48" stopColor="#53b5ff" /><stop offset=".5" stopColor="#c4faff" />
        <stop offset=".53" stopColor="#3988ff" /><stop offset=".95" stopColor="#18399e" />
        <stop offset="1" stopColor="#5498ff" />
      </linearGradient>
      <radialGradient id={id + "pool"}>
        <stop stopColor="#c4fcff" /><stop offset=".28" stopColor="#48c5ff" />
        <stop offset=".7" stopColor="#1c60f7" /><stop offset="1" stopColor="#1e43b5" />
      </radialGradient>
      <pattern id={id+"track"} patternUnits="userSpaceOnUse" width="80" height="33">
        <path d="M0 0L80 33M0 33L80 0" stroke="#71a4ff" strokeOpacity=".23" strokeWidth=".8"/>
      </pattern>
      <filter id={id + "bloom"} x="-100%" y="-150%" width="300%" height="400%">
        <feGaussianBlur stdDeviation="8" />
      </filter>
    </defs>
    <rect x="-240" y="-160" width="1100" height="670" fill={paint("track")} />
    <g stroke="#669fff" strokeWidth="1.25" strokeLinejoin="round">
      <path d="M-50 82L100 144L180 111L250 140L380 86L420 103L560 45M-30 230L99 177L219 227L338 178L497 244" opacity=".58" />
      <path d="M20 12L140 62L60 95L212 158M283 211L420 154L499 186L587 150M212 242L96 194L16 227" strokeDasharray="4 5" />
      <g fill="#a6f5ff">
        {[[100,144],[140,62],[60,95],[420,103],[420,154],[380,86],[99,177],[419,211],[95,194]].map(([x,y]) =>
          <g key={x+"-"+y}><circle cx={x} cy={y} r="5" opacity=".23" /><circle cx={x} cy={y} r="2.4" /></g>)}
      </g>
    </g>
    <g stroke="#c4eaff" strokeWidth="1.25">
      <path d="M174 45h8m-4 -4v8M379 125h10m-5 -5v10M142 216h8m-4 -4v8M365 228h6m-3 -3v6M448 55h8m-4 -4v8M92 122h6m-3 -3v6"/>
    </g>
    <g transform="translate(255 169)">
      <path d={tile} transform="translate(0 25) scale(1.15)" fill="#2369ff" filter={paint("bloom")} />
      {[27,13,0].map((offset, i) => <g key={offset} transform={`translate(0 ${offset})`} opacity={.58 + i * .21}>
        <path d="M-124 0V7Q-124 9 -119 11L-10 56Q0 60 10 56L119 11Q124 9 124 7V0Z" fill={paint("edge")} stroke="#78c5ff" strokeWidth=".8"/>
        <path d={tile} fill={i === 2 ? paint("pool") : "#163ca8"} stroke={i === 2 ? "#b0ecff" : "#729fff"} strokeWidth="1.5" />
        <path d="M-114 9L-58 32M67 28L86 20" stroke="#d2f5ff" />
        <circle cx="102" cy="13.5" r="1.35" fill="#d9ffff"/><circle cx="108" cy="11" r="1.35" fill="#d9ffff"/>
      </g>)}
      <path d={tile} transform="scale(.84)" stroke="#9bddff" strokeWidth=".85" opacity=".65"/>
      <ellipse ry="10" rx="60" fill="#bafaff" filter={paint("bloom")} />
    </g>
    <g transform="translate(186 49) skewY(-10)">
      <rect y="5" width="137" height="118" rx="21" fill="#2479ff" filter={paint("bloom")} />
      <rect x="-7" y="-3" width="137" height="118" rx="20" fill={paint("edge")} stroke="#79cdff" />
      <rect width="137" height="118" rx="20" fill={paint("glass")} stroke="#b2f0ff" strokeWidth="1.6" />
      <rect x="4" y="4" width="129" height="110" rx="17" stroke="#dbf5ff" opacity=".4" />
      <path d="M1 20Q1 1 20 1H104L2 103Z" fill="white" opacity=".085"/>
      <path transform="translate(6 1) scale(.1 .092)" fill="#fff" fillRule="evenodd" d="M250 293.5 H786 C798 293.5 809.5 298 818 306.5 L892 380 C900.4 388.4 905 399.7 905 411.6 V468 C905 481.8 916.2 493 930 493 H1022 C1060.9 493 1092.5 524.6 1092.5 563.5 V905.5 C1092.5 944.2 1061.2 975.5 1022.5 975.5 H847 C821.5 975.5 798.4 961 787 937.7 C782.7 928.9 773.8 923.3 764 923.3 H250 C201.7 923.3 162.5 884.1 162.5 835.8 V381 C162.5 332.7 201.7 293.5 250 293.5 Z M298.5 378.5 A28 28 0 1 0 242.5 378.5 A28 28 0 1 0 298.5 378.5 Z M384 378.5 A28 28 0 1 0 328 378.5 A28 28 0 1 0 384 378.5 Z M710.5 400 H817.5 L579.5 854.2 H471.7 Z M887.5 881.2 H993.5 A13.7 13.7 0 0 1 993.5 908.6 H887.5 A13.7 13.7 0 0 1 887.5 881.2 Z"/>
    </g>
    <g transform="translate(95 76) skewY(11)" stroke="#96cbff" strokeLinecap="round" strokeLinejoin="round">
      <rect width="44" height="39" rx="9" fill="#1844a0" />
      <path d="M12 13L19 20L12 27M22 27H32" stroke="#defaff" strokeWidth="2.3" />
    </g>
    <g transform="translate(359 45) skewY(-11)" stroke="#96cbff" strokeLinecap="round" strokeLinejoin="round">
      <rect width="44" height="39" rx="9" fill="#1844a0" />
      <path d="M15 14L9 20L15 26M29 14L35 20L29 26M25 11L19 29" stroke="#defaff" strokeWidth="2.3" />
    </g>
  </svg>;
}
