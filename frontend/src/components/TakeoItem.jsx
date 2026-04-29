import { useState, useEffect } from "react";
import { NavIcon } from "../icons/navIcons";
import { formatTime } from "../hooks/useSession";

export function TakeoItem({ takeo, index, onUpdate, onDelete }) {
  const distM = takeo.distanceMm / 1000;
  const [reference, setReference] = useState(takeo.reference || "");

  useEffect(() => {
    setReference(takeo.reference || "");
  }, [takeo.reference]);

  const handleBlur = () => {
    if (reference !== takeo.reference) {
      onUpdate(takeo.id, { reference });
    }
  };

  return (
    <div className="takeo-item">
      <div className="takeo-thumb">
        {takeo.imageType === "photo" ? (
          <img src={takeo.image} alt="ref" />
        ) : takeo.imageType === "preset" ? (
          <NavIcon iconKey={takeo.presetKey} size={28} color="#1e3a5f" />
        ) : (
          <span className="takeo-num">{index + 1}</span>
        )}
        <span className="takeo-dist">{distM < 1000 ? `${distM.toFixed(0)} m` : `${(distM/1000).toFixed(2)} km`}</span>
      </div>

      <div className="takeo-info">
        <div className="takeo-meta">
          <label>
            Referencia:
            <input
              type="text"
              value={reference}
              onChange={(e) => setReference(e.target.value)}
              onBlur={handleBlur}
            />
          </label>
          <span>Total: {(takeo.distanceMm / 1_000_000).toFixed(3)} km</span>
          <span>Parcial: {((takeo.lapDistanceMm ?? 0) / 1_000_000).toFixed(3)} km</span>
          <span>Tiempo lap: {formatTime(takeo.lapTimeMs)}</span>
          <span>Hora: {formatTime(takeo.globalTimeMs)}</span>
        </div>
      </div>

      <div className="takeo-right">
        <span className="takeo-speed">{takeo.speed.toFixed(1)} km/h</span>
        <button className="takeo-delete" onClick={() => onDelete(takeo.id)}>
          <TrashIcon />
        </button>
      </div>
    </div>
  );
}

function TrashIcon() {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <polyline points="3 6 5 6 21 6"/>
      <path d="M19 6l-1 14H6L5 6"/>
      <path d="M10 11v6M14 11v6"/>
      <path d="M9 6V4h6v2"/>
    </svg>
  );
}
