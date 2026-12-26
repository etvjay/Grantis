/**
 * Dual-rail clearing plate: the upper copper payment rail terminates at a
 * solid posting square; the lower petrol access rail stops at two closed gate
 * blades with an uninked dashed guide beyond. Pure static SVG — readable in
 * grayscale, at 360px, and with prefers-reduced-motion.
 */
export function DualRailPlate() {
  return (
    <div className="gr-hero-art" aria-hidden="true">
      <svg
        viewBox="0 0 720 360"
        preserveAspectRatio="xMidYMid meet"
        focusable="false"
        aria-hidden="true"
      >
        {/* Four corner registration ticks */}
        <path
          d="M28 52V28H52 M668 28H692V52 M692 308V332H668 M52 332H28V308"
          fill="none"
          stroke="rgba(195,210,212,0.18)"
          strokeWidth="1"
          vectorEffect="non-scaling-stroke"
        />

        {/* Two subtle horizontal datum lines */}
        <line
          x1="40"
          y1="112"
          x2="660"
          y2="112"
          stroke="rgba(195,210,212,0.12)"
          strokeWidth="1"
          vectorEffect="non-scaling-stroke"
        />
        <line
          x1="40"
          y1="224"
          x2="660"
          y2="224"
          stroke="rgba(195,210,212,0.12)"
          strokeWidth="1"
          vectorEffect="non-scaling-stroke"
        />

        {/* Track 1: solid copper payment line terminating at 8x8 posting square */}
        <line
          x1="40"
          y1="112"
          x2="366"
          y2="112"
          stroke="#e0713a"
          strokeWidth="2"
          vectorEffect="non-scaling-stroke"
        />
        <rect x="366" y="108" width="8" height="8" fill="#e0713a" />

        {/* Neutral dotted witness line descending toward the gate input (no arrow) */}
        <line
          x1="370"
          y1="120"
          x2="370"
          y2="216"
          stroke="rgba(195,210,212,0.38)"
          strokeWidth="1"
          strokeDasharray="3 5"
          vectorEffect="non-scaling-stroke"
        />

        {/* Track 2: solid petrol access rail meeting two closed gate blades */}
        <line
          x1="40"
          y1="224"
          x2="390"
          y2="224"
          stroke="#4c96a8"
          strokeWidth="2"
          vectorEffect="non-scaling-stroke"
        />
        <line
          x1="398"
          y1="201"
          x2="398"
          y2="247"
          stroke="#a1d5df"
          strokeWidth="2"
          vectorEffect="non-scaling-stroke"
        />
        <line
          x1="408"
          y1="201"
          x2="408"
          y2="247"
          stroke="#a1d5df"
          strokeWidth="2"
          vectorEffect="non-scaling-stroke"
        />

        {/* Uninked dashed continuation beyond the closed gate */}
        <line
          x1="420"
          y1="224"
          x2="660"
          y2="224"
          stroke="rgba(195,210,212,0.16)"
          strokeWidth="1.25"
          strokeDasharray="5 7"
          vectorEffect="non-scaling-stroke"
        />
      </svg>
    </div>
  );
}
