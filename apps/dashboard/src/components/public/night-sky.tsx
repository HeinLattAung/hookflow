/** The hill behind a street. */
export const HILL = '#3f5bc8';

/** The moon, and some stars. */
export const Sky = ({
  moon: [x, y, r],
  stars,
}: {
  moon: [x: number, y: number, r: number];
  stars: [x: number, y: number, r: number][];
}) => (
  <g stroke="none" fill="#cfe4ff">
    <circle cx={x} cy={y} r={r} fill="#e6f6ff" />
    <circle cx={x - r * 0.3} cy={y - r * 0.2} r={r * 0.2} fill="#bcd8ef" />
    {stars.map(([x, y, r]) => (
      <circle key={x} cx={x} cy={y} r={r} />
    ))}
  </g>
);
