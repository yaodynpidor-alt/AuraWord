/* Caption buttons of the frameless AuraWord window (Windows 11 geometry: 46x48 px, close = #c42b1c on hover).
   Each button calls the real Tauri window API (see desktop.ts); this component is rendered only inside the desktop shell. */
import { useEffect, useState } from "react";
import { windowClose, windowIsMaximized, windowMinimize, windowOnState, windowToggleMaximize } from "./desktop";
import { tr, useUiLang } from "./i18n";

const sv = { width: 10, height: 10, viewBox: "0 0 10 10", fill: "none", stroke: "currentColor", strokeWidth: 1 } as const;

export function WindowControls() {
  const lang = useUiLang();
  const [max, setMax] = useState(false);
  useEffect(() => {
    let off: (() => void) | undefined, dead = false;
    windowIsMaximized().then((m) => { if (!dead) setMax(m); }).catch(() => {});
    windowOnState((m) => { if (!dead) setMax(m); }).then((u) => { if (dead) u(); else off = u; }).catch(() => {});
    return () => { dead = true; off?.(); };
  }, []);
  const minLbl = tr(lang, "Свернуть");
  const maxLbl = tr(lang, max ? "Восстановить" : "Развернуть");
  const closeLbl = tr(lang, "Закрыть");
  return (
    <div className="win-controls" role="group" aria-label={tr(lang, "Управление окном")}>
      <button className="win-btn" data-win="minimize" title={minLbl} aria-label={minLbl} onClick={() => void windowMinimize()}>
        <svg {...sv}><path d="M0 5.5H10" /></svg>
      </button>
      <button className="win-btn" data-win="maximize" title={maxLbl} aria-label={maxLbl} onClick={() => void windowToggleMaximize()}>
        {max ? <svg {...sv}><path d="M2.5 2.5V0.5H9.5V7.5H7.5" /><rect x="0.5" y="2.5" width="7" height="7" /></svg> : <svg {...sv}><rect x="0.5" y="0.5" width="9" height="9" /></svg>}
      </button>
      <button className="win-btn win-close" data-win="close" title={closeLbl} aria-label={closeLbl} onClick={() => void windowClose()}>
        <svg {...sv}><path d="M0.5 0.5L9.5 9.5M9.5 0.5L0.5 9.5" /></svg>
      </button>
    </div>
  );
}
