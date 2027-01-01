import type { ReactNode } from 'react';

/** The same in light and dark, so a drawing stands on `stage` or `frame`. */
export const INK = '#0d1633';
export const PAPER = '#ffffff';
export const SKY = '#b5cdfb';
const ICE = '#bfeaf5';
export const LAMP = '#ffe9a8';
export const RED = '#d3263a';

/** The wall and the awning of a shop. */
const SHOPS = [
  ['#8f9be0', '#5b3fb0'],
  ['#8fd1b6', '#0a7f5b'],
  ['#f2a58e', '#c8553a'],
  ['#b5cdfb', '#d3263b'],
  ['#ffe0a3', '#1f6fb2'],
  ['#e3b5dd', '#8a2f7a'],
] as const;

/** Where a drawing stands inside a larger one. */
type Place = [x?: number, y?: number, width?: number, height?: number];

/**
 * The size comes from `className`, or from `place` inside another drawing. Without a label it is only decoration, for
 * where the words beside it say the same.
 */
export function Drawing({
  viewBox,
  label,
  place = [],
  className = '',
  children,
}: {
  viewBox: string;
  label?: string;
  place?: Place;
  className?: string;
  children: ReactNode;
}) {
  const [x, y, width, height] = place;
  return (
    <svg
      viewBox={viewBox}
      {...{ x, y, width, height }}
      {...(label
        ? { role: 'img', 'aria-label': label }
        : { 'aria-hidden': true })}
      data-marks
      fill="none"
      stroke={INK}
      strokeWidth="3.5"
      strokeLinecap="round"
      strokeLinejoin="round"
      className={`block shrink-0 ${className}`}
    >
      {children}
    </svg>
  );
}

/** An endpoint. Its shutter is down while it does not accept webhooks. */
export function Shop({
  sign,
  number,
  isOpen,
  label,
  place,
  className = place ? '' : 'h-48',
}: {
  /** From `signsOf`. */
  sign: string;
  /** Its place in the order in which the endpoints were added. */
  number: number;
  isOpen: boolean;
  label?: string;
  place?: Place;
  className?: string;
}) {
  const [wall, awning] = SHOPS[number % SHOPS.length]!;
  return (
    <Drawing
      viewBox="2 18 176 176"
      label={label}
      place={place}
      className={className}
    >
      <path d="M14 40h152v152H14z" fill={wall} />
      <path d="M26 96h66v60H26z" fill={LAMP} />
      <path d="M59 96v60M26 126h66" strokeWidth="2.5" />
      <path d="M106 96h46v96h-46z" fill={PAPER} />
      <path d="M115 106h28v34h-28z" fill={LAMP} />
      <circle cx="143" cy="152" r="2.5" fill={INK} />
      <g className="shutter" data-up={isOpen ? '' : undefined}>
        <path d="M20 76h140v116H20z" fill="#a9b2cc" />
        <path
          d="M20 98h140M20 111h140M20 124h140M20 137h140M20 150h140M20 163h140M20 176h140"
          strokeWidth="2"
        />
      </g>
      {[0, 1, 2, 3, 4, 5].map((stripe) => (
        <path
          key={stripe}
          d={`M${6 + stripe * 28} 56h28v17a14 14 0 0 1-28 0z`}
          fill={stripe % 2 ? PAPER : awning}
        />
      ))}
      <path d="M4 20h172v36H4z" fill={INK} />
      <text
        x="90"
        y="44.5"
        textAnchor="middle"
        fontSize="19"
        fontWeight="600"
        fill={PAPER}
        stroke="none"
      >
        {sign}
      </text>
    </Drawing>
  );
}

export const Letter = ({
  at,
  width = 24,
  height = 15,
  turn = 0,
  color = PAPER,
}: {
  at: [x: number, y: number];
  width?: number;
  height?: number;
  turn?: number;
  color?: string;
}) => (
  <g transform={`translate(${at.join(' ')}) rotate(${turn})`}>
    <path d={`M0 0h${width}v${height}H0z`} fill={color} />
    <path d={`M0 0l${width / 2} ${height * 0.6}L${width} 0`} />
  </g>
);

/** HookFlow itself: the courier that carries webhooks. */
export const Pigeon = ({
  withLetter = false,
  isFlying = false,
  label,
  place,
  className = place ? '' : 'h-20',
}: {
  withLetter?: boolean;
  isFlying?: boolean;
  label?: string;
  place?: Place;
  className?: string;
}) => (
  <Drawing
    viewBox={
      isFlying
        ? '-20 -26 124 128'
        : withLetter
          ? '-20 -4 124 106'
          : '-20 -4 124 79'
    }
    label={label}
    place={place}
    className={className}
  >
    {withLetter && (
      <>
        <path d="m40 60-4 14m14-14 6 14" />
        <Letter at={[28, 74]} width={38} height={25} />
        <circle cx="47" cy="89" r="4.5" fill={RED} strokeWidth="2" />
      </>
    )}
    {!withLetter && !isFlying && (
      <path d="M40 60v12h-6m6 0h6m4-12v12h-6m6 0h6" stroke="#f0803c" />
    )}
    <path d="m14 36-30-6 6 11-8 9 36 2z" fill={SKY} />
    <path
      d="M8 42c6-20 30-22 48-20 2-16 28-20 30 0 2 24-16 40-44 40C24 62 12 56 8 42z"
      fill={PAPER}
    />
    <path d="m86 20 15 6-15 5z" fill="#ffd166" />
    <circle cx="76" cy="21" r="2.6" fill={INK} stroke="none" />
    <path d="M58 11C60-4 82-6 86 9l10 3c-12 2-26 2-38-1z" fill={RED} />
    {isFlying ? (
      <path
        d="M22 30C34-8 54-18 66-20 66 4 62 30 50 42c-12 4-22 0-28-12z"
        fill={SKY}
        className="flaps"
      />
    ) : (
      <path d="M14 40c8-16 30-18 40-6-4 16-24 20-40 12z" fill={SKY} />
    )}
  </Drawing>
);

const HOLES = [0, 1, 2].flatMap((row) =>
  [0, 1, 2].map((column) => ({ x: 24 + column * 48, y: 92 + row * 32 })),
);
/** In which pigeonhole, how it lies, and its colour. */
const LETTERS = [
  [0, -6, PAPER],
  [1, 4, ICE],
  [3, 5, SKY],
  [5, -4, PAPER],
  [7, 3, PAPER],
  [8, -5, ICE],
] as const;

/** HookFlow as a place: letters wait in its pigeonholes. */
export const PostOffice = ({
  label,
  place,
  className = place ? '' : 'h-72',
}: {
  label?: string;
  place?: Place;
  className?: string;
}) => (
  <Drawing
    viewBox="-2 -28 192 280"
    label={label}
    place={place}
    className={className}
  >
    <path d="M150 30v-52" />
    <path d="M150-22c14-8 22 8 38 0V2c-16 8-24-8-38 0z" fill={RED} />
    <path d="M8 56h168v194H8z" fill="#8aa4ff" />
    <path d="M0 30h184v34H0z" fill={INK} />
    <text
      x="106"
      y="54"
      textAnchor="middle"
      fontSize="20"
      fontWeight="600"
      fill={PAPER}
      stroke="none"
    >
      HookFlow
    </text>
    <g transform="translate(28 34) scale(1.05)" strokeWidth="3">
      <path d="M6 3v10a6 6 0 0 0 12 0V6" stroke={PAPER} />
      <path d="m13.5 9.5 4.5-4.5 4.5 4.5" stroke="#ff7a86" />
    </g>
    <path d="M18 86h148v102H18z" fill={PAPER} />
    {HOLES.map(({ x, y }) => (
      <path key={`${x} ${y}`} d={`M${x} ${y}h40v26H${x}z`} fill="#2b3763" />
    ))}
    {LETTERS.map(([hole, turn, color]) => (
      <Letter
        key={hole}
        at={[HOLES[hole]!.x + 8, HOLES[hole]!.y + 7]}
        turn={turn}
        color={color}
      />
    ))}
    <path d="M8 206h168" />
    <path d="M70 206h44v44H70z" fill="#ffd166" />
    <path d="M92 206v44" strokeWidth="2.5" />
  </Drawing>
);
