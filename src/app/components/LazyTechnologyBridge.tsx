"use client";

import dynamic from "next/dynamic";
import { useRef } from "react";
import { useNearViewport } from "./useNearViewport";
import type { TechnologyBrand } from "./TechnologyBridge";

// The interactive bridge pulls in the `motion` animation library (~170 KB). It is
// imported only when the section approaches the viewport; until then a box of the
// same size holds its place (well below the fold, so nothing visible moves) and the
// technology names stay in the server-rendered HTML for crawlers and screen readers.
const TechnologyBridge = dynamic(() => import("./TechnologyBridge").then(module => module.TechnologyBridge), {
  ssr: false,
  loading: () => <BridgePlaceholder />,
});

function BridgePlaceholder({ names }: { names?: readonly string[] }) {
  return (
    <div aria-hidden={names ? undefined : true} className="relative mx-auto w-[400px] max-w-full overflow-hidden rounded-[32px] modern:bg-[var(--public-panel,white)] og:bg-white og:border og:border-[#e9ded1] og:bg-[#fffaf3]">
      <div style={{ aspectRatio: "400 / 148" }} />
      <div style={{ height: 223 }} />
      {names && <ul className="sr-only">{names.map(name => <li key={name}>{name}</li>)}</ul>}
    </div>
  );
}

export function LazyTechnologyBridge({ technologies }: { technologies: readonly TechnologyBrand[] }) {
  const ref = useRef<HTMLDivElement>(null);
  const near = useNearViewport(ref, "800px");
  return (
    <div ref={ref}>
      {near ? <TechnologyBridge technologies={technologies} /> : <BridgePlaceholder names={technologies.map(technology => technology.name)} />}
    </div>
  );
}
