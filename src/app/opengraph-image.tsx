import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { ImageResponse } from "next/og";
import { socialImageAlt } from "./site-metadata";

// Shared 1200x630 social card in SparkLab's existing palette: warm white,
// charcoal type and the orange accent, with the SparkLab mark.
export const alt = socialImageAlt;
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

export default async function Image() {
  const mark = `data:image/png;base64,${(await readFile(join(process.cwd(), "public/sparklab-mark-512.png"))).toString("base64")}`;
  return new ImageResponse(
    <div style={{ width: "100%", height: "100%", display: "flex", flexDirection: "column", justifyContent: "space-between", padding: "64px 72px", background: "#fffcf8", color: "#242321", fontFamily: "sans-serif", position: "relative" }}>
      <div style={{ position: "absolute", right: -160, top: -160, width: 560, height: 560, borderRadius: 560, background: "radial-gradient(circle, rgba(217,107,50,.18), rgba(217,107,50,0) 70%)", display: "flex" }} />
      <div style={{ display: "flex", alignItems: "center", gap: 20 }}>
        {/* eslint-disable-next-line @next/next/no-img-element -- ImageResponse renders plain img */}
        <img src={mark} width={72} height={72} alt="" />
        <span style={{ fontSize: 40, fontWeight: 700, letterSpacing: "-0.02em" }}>SparkLab</span>
      </div>
      <div style={{ display: "flex", flexDirection: "column" }}>
        <span style={{ fontSize: 26, fontWeight: 700, letterSpacing: "0.14em", color: "#b9562d" }}>CREATIVE TECHNOLOGY STUDIO</span>
        <span style={{ marginTop: 18, fontSize: 74, fontWeight: 700, lineHeight: 1.02, letterSpacing: "-0.045em", maxWidth: 940 }}>
          AI automation, websites, apps &amp; custom software.
        </span>
      </div>
      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", fontSize: 26, color: "#77716b" }}>
        <span>Bangladesh-based · Working worldwide</span>
        <span style={{ display: "flex", alignItems: "center", gap: 12, color: "#242321", fontWeight: 700 }}>
          <span style={{ width: 14, height: 14, borderRadius: 14, background: "#d96b32", display: "flex" }} />sparklabltd.com
        </span>
      </div>
      <div style={{ position: "absolute", left: 0, bottom: 0, width: "100%", height: 10, background: "#d96b32", display: "flex" }} />
    </div>,
    size,
  );
}
