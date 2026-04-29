export const NAV_ICONS = [
  { key: "straight", label: "Recto" },
  { key: "curve-right", label: "Curva derecha" },
  { key: "curve-left", label: "Curva izquierda" },
  { key: "turn-right", label: "Giro derecha" },
  { key: "turn-left", label: "Giro izquierda" },
  { key: "uturn", label: "Media vuelta" },
  { key: "cross", label: "Cruce" },
  { key: "t-right", label: "T derecha" },
  { key: "t-left", label: "T izquierda" },
  { key: "bump", label: "Lomada" },
  { key: "traffic-light", label: "Semáforo" },
  { key: "gas-station", label: "Servicentro" },
  { key: "bridge", label: "Puente" },
  { key: "roundabout", label: "Rotonda" },
  { key: "school", label: "Escuela" },
  { key: "stop", label: "Pare" },
  { key: "danger", label: "Peligro" },
  { key: "railroad", label: "Cruce ferroviario" },
];

const S = {
  width: 32,
  height: 32,
  viewBox: "0 0 32 32",
  fill: "none",
  stroke: "currentColor",
  strokeWidth: 2.4,
  strokeLinecap: "round",
  strokeLinejoin: "round",
};

export function NavIcon({ iconKey, size = 32, color = "currentColor" }) {
  const props = { ...S, width: size, height: size, stroke: color };

  switch (iconKey) {
    case "straight":
      return <svg {...props}><path d="M16 28V8" /><path d="M10 14l6-6 6 6" /></svg>;

    case "curve-right":
      return <svg {...props}><path d="M10 28Q10 14 22 8" /><path d="M16 8h6v6" /></svg>;

    case "curve-left":
      return <svg {...props}><path d="M22 28Q22 14 10 8" /><path d="M16 8h-6v6" /></svg>;

    case "turn-right":
      return <svg {...props}><path d="M8 28V16h12" /><path d="M14 10l6 6-6 6" /></svg>;

    case "turn-left":
      return <svg {...props}><path d="M24 28V16H12" /><path d="M18 10l-6 6 6 6" /></svg>;

    case "uturn":
      return <svg {...props}><path d="M10 28V14a6 6 0 0 1 12 0v4" /><path d="M16 12l6 6-6 6" /></svg>;

    case "cross":
      return <svg {...props}><path d="M16 4v24M4 16h24" /><path d="M12 8l4-4 4 4" /></svg>;

    case "t-right":
      return <svg {...props}><path d="M16 4v16M16 20h10" /><path d="M20 14l6 6-6 6" /><path d="M4 20h12" /></svg>;

    case "t-left":
      return <svg {...props}><path d="M16 4v16M16 20H6" /><path d="M12 14l-6 6 6 6" /><path d="M16 20h12" /></svg>;

    case "bump":
      return <svg {...props}><path d="M4 22h24" /><path d="M6 22c2 0 2-6 5-6s3 6 5 6 2-6 5-6 3 6 5 6" /></svg>;

    case "traffic-light":
      return <svg {...props}><rect x="11" y="4.5" width="10" height="17" rx="3" /><circle cx="16" cy="9" r="1.2" /><circle cx="16" cy="13.5" r="1.2" /><circle cx="16" cy="18" r="1.2" /><path d="M16 21.5V28" /></svg>;

    case "gas-station":
      return <svg {...props}><path d="M8 26V8h10v18" /><path d="M8 12h10" /><path d="M18 10h4l2 2v9a2 2 0 0 1-4 0v-4" /><path d="M12 16v6" /></svg>;

    case "bridge":
      return <svg {...props}><path d="M4 22h24" /><path d="M8 22v-5a8 8 0 0 1 16 0v5" /><path d="M12 22v-5M20 22v-5" /></svg>;

    case "roundabout":
      return <svg {...props}><circle cx="16" cy="16" r="6" /><path d="M16 5v5" /><path d="M16 5l-3 3" /><path d="M27 16h-5" /><path d="M27 16l-3-3" /><path d="M16 27v-5" /><path d="M16 27l3-3" /><path d="M5 16h5" /><path d="M5 16l3 3" /></svg>;

    case "school":
      return <svg {...props}><path d="M6 26V13l10-5 10 5v13" /><path d="M11 26v-6h10v6" /><path d="M16 8V4" /><path d="M16 4h5" /></svg>;

    case "stop":
      return <svg {...props}><path d="M12 4h8l6 6v8l-6 6h-8l-6-6v-8Z" /><path d="M12 16h8" /></svg>;

    case "danger":
      return <svg {...props}><path d="M16 5 28 27H4Z" /><path d="M16 12v7" /><circle cx="16" cy="23" r="0.9" fill="currentColor" stroke="none" /></svg>;

    case "railroad":
      return <svg {...props}><path d="M11 6l10 20" /><path d="M21 6L11 26" /><path d="M9 11h14" /><path d="M7 17h18" /><path d="M5 23h22" /></svg>;

    default:
      return <svg {...props}><circle cx="16" cy="16" r="6" /></svg>;
  }
}
