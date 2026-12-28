// Dev-only icon contact sheet: every icon at 16/18/20/24/28 px. Served by `vite` at /sheet.html, never part of the build.
import { createRoot } from "react-dom/client";
import { Icon, iconNames } from "./icons";
const only = new URLSearchParams(location.search).get("names")?.split(",");
const names = (only ?? iconNames).filter((n) => iconNames.includes(n));
const scale = +(new URLSearchParams(location.search).get("zoom") || 1);
createRoot(document.getElementById("root")!).render(
  <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, 330px)", gap: 4, padding: 6, font: "10px sans-serif", zoom: scale }}>
    {names.map((n) => (
      <div key={n} style={{ display: "flex", alignItems: "center", gap: 8, border: "1px solid #eee", padding: "3px 4px", height: 36 }}>
        <span style={{ width: 70, overflow: "hidden", color: "#555" }}>{n}</span>
        {[16, 18, 20, 24, 28].map((s) => <span key={s} style={{ width: 40, display: "grid", placeItems: "center" }}><Icon name={n} size={s} /></span>)}
      </div>
    ))}
  </div>
);
