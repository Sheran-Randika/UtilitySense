import { readFile } from "node:fs/promises";
import path from "node:path";
import { ImageResponse } from "next/og";

export const alt = "UtilitySense – find out where your electricity and water go";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

/** Social share card used for every page that does not define its own. */
export default async function OpenGraphImage() {
  const logo = await readFile(path.join(process.cwd(), "public/icons/logo-mark.png"));
  const logoSrc = `data:image/png;base64,${logo.toString("base64")}`;
  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          flexDirection: "column",
          justifyContent: "space-between",
          padding: "72px 80px",
          background: "linear-gradient(135deg, #ecfdf5 0%, #ffffff 55%, #f0f9ff 100%)",
          fontFamily: "sans-serif",
          color: "#0f172a",
        }}
      >
        <div style={{ display: "flex", alignItems: "center", gap: 18 }}>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={logoSrc} width={68} height={68} alt="" style={{ objectFit: "contain" }} />
          <div style={{ display: "flex", fontSize: 40, fontWeight: 800 }}>
            Utility<span style={{ color: "#059669" }}>Sense</span>
          </div>
        </div>

        <div style={{ display: "flex", flexDirection: "column", gap: 22 }}>
          <div style={{ display: "flex", flexWrap: "wrap", columnGap: 20, fontSize: 70, fontWeight: 800, lineHeight: 1.1, letterSpacing: -1.5 }}>
            {[
              ["Know", ""],
              ["where", ""],
              ["every", ""],
              ["kWh", "#d97706"],
              ["and", ""],
              ["litre", "#0284c7"],
              ["goes.", ""],
            ].map(([word, color]) => (
              <span key={word} style={color ? { color } : {}}>
                {word}
              </span>
            ))}
          </div>
          <div style={{ display: "flex", fontSize: 30, color: "#475569", lineHeight: 1.35, maxWidth: 940 }}>
            Compare your meter with your appliances and water use, and see why your bill went up.
          </div>
        </div>

        <div style={{ display: "flex", gap: 16, fontSize: 24, fontWeight: 600 }}>
          {[
            { label: "CEB · LECO", bg: "#fef3c7", fg: "#92400e" },
            { label: "NWSDB", bg: "#e0f2fe", fg: "#075985" },
            { label: "Sri Lanka · LKR", bg: "#d1fae5", fg: "#065f46" },
          ].map((chip) => (
            <div
              key={chip.label}
              style={{ display: "flex", padding: "10px 22px", borderRadius: 999, background: chip.bg, color: chip.fg }}
            >
              {chip.label}
            </div>
          ))}
        </div>
      </div>
    ),
    size,
  );
}
