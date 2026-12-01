type Props = {
  color: string;
  label: string;
  size?: number;
};

/**
 * A highway route shield (like the ones on interstate signs) used as each person's marker.
 * Drawn as an SVG so it scales cleanly and can sit inside other SVGs (the map).
 */
export default function Shield({ color, label, size = 30 }: Props) {
  return (
    <svg className="shield" width={size} height={size * 1.1} viewBox="0 0 32 35" aria-hidden="true">
      <ShieldShape color={color} label={label} />
    </svg>
  );
}

/** The bare shield shape, for use inside an existing <svg> (centered on 16,17). */
export function ShieldShape({ color, label }: { color: string; label: string }) {
  return (
    <>
      <path d="M3 3.5h26c1 0 1.6.7 1.6 1.6v7.2C30.6 23 23.6 29.6 16 33 8.4 29.6 1.4 23 1.4 12.3V5.1C1.4 4.2 2 3.5 3 3.5Z"
        fill="#fff" />
      <path d="M5 6h22c.7 0 1.1.4 1.1 1.1v5.2C28.1 21.4 22.2 27 16 30.2 9.8 27 3.9 21.4 3.9 12.3V7.1C3.9 6.4 4.3 6 5 6Z"
        fill={color} />
      <text x="16" y="20.5" textAnchor="middle" className="shield-text">{label}</text>
    </>
  );
}
