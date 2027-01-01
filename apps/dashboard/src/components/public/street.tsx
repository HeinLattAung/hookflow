import { useEffect, useState } from 'react';
import { INK, PAPER, Pigeon, PostOffice, RED, Shop } from '../drawings';
import { HILL, Sky } from './night-sky';

/** As long as `flies` in globals.css. */
const FLIGHT_MS = 600;

const SPOTS = {
  /** On the post office, until the next knock. */
  roof: [700, 95],
  /** In front of the shop, with the letter. */
  door: [862, 262],
  /** Beside the open shop, without it. */
  done: [868, 313],
} as const;
export type Spot = keyof typeof SPOTS;

/**
 * The street of the first page. It shows the same as the words and the route
 * below it, so it is hidden from screen readers.
 */
export function Street({
  spot,
  hasLetter,
  isOpen,
}: {
  spot: Spot;
  hasLetter: boolean;
  isOpen: boolean;
}) {
  const [landedAt, setLandedAt] = useState(spot);
  useEffect(() => {
    const timer = setTimeout(() => setLandedAt(spot), FLIGHT_MS);
    return () => clearTimeout(timer);
  }, [spot]);
  const isFlying = spot === 'door' || landedAt !== spot;
  const [x, y] = SPOTS[spot];
  return (
    <svg
      viewBox="0 0 1200 400"
      // On a narrow screen only the post office and the shop are left.
      preserveAspectRatio="xMaxYMax slice"
      aria-hidden
      data-marks
      fill="none"
      stroke={INK}
      strokeWidth="3.5"
      strokeLinecap="round"
      strokeLinejoin="round"
      // On a very wide one it stays in the middle, and the hill goes on.
      className="mx-auto block h-[max(33.34vw,min(62vw,18.75rem))] max-h-160 w-full max-w-480 min-[1921px]:overflow-visible"
    >
      <path
        d="M540 400C640 190 790 120 930 140c130 18 190 100 300 74c180-42 600 20 1400 40V400z"
        fill={HILL}
        stroke="none"
      />
      <Sky
        moon={[985, 36, 30]}
        stars={[
          [690, 30, 2],
          [800, 20, 3],
          [900, 18, 2],
          [1090, 30, 2.5],
          [1165, 60, 2],
          [560, 250, 2],
          [420, 280, 2],
          [300, 262, 2.5],
        ]}
      />
      <path
        d="M830 262c12-62 22-94 42-116M830 262c70-48 160-72 220-104"
        stroke="#dff1ff"
        strokeWidth="3"
        strokeDasharray="1 10"
      />
      <Shop sign="Accounting" number={1} isOpen place={[851, 71, 88, 88]} />
      <Shop sign="Warehouse" number={2} isOpen place={[1041, 91, 88, 88]} />
      <Laptop />
      <PostOffice place={[650, 110, 192, 280]} />
      <Shop
        sign="Night Shop"
        number={0}
        isOpen={isOpen}
        place={[987, 214, 176, 176]}
      />
      <path d="M-1400 394h4000" strokeWidth="12" />
      <g className="flies" style={{ translate: `${x}px ${y}px` }}>
        {/* It looks where it flies to. */}
        <g
          transform={
            isFlying && spot === 'roof' ? 'translate(84) scale(-1 1)' : ''
          }
        >
          {isFlying ? (
            <Pigeon
              isFlying
              withLetter={hasLetter}
              place={[-20, -26, 124, 128]}
            />
          ) : (
            <Pigeon place={[-20, -4, 124, 79]} />
          )}
        </g>
      </g>
    </svg>
  );
}

/** Where the webhooks come from: someone's own server. */
const Laptop = () => (
  <g transform="translate(30 222)">
    <path d="M10 104h170M28 104v62M162 104v62" />
    <path d="M44 22h100a8 8 0 0 1 8 8v62H36V30a8 8 0 0 1 8-8z" fill={INK} />
    <path d="M46 33h96v50H46z" fill={PAPER} stroke="none" />
    <path d="M26 92h136l8 12H18z" fill="#a9b2cc" />
    <path d="m55 44 7 6-7 6" stroke={RED} />
    <path d="M69 57h22M55 68h48M110 68h16" />
    <path d="M166 74h20v24a6 6 0 0 1-6 6h-8a6 6 0 0 1-6-6z" fill={RED} />
    <path d="M186 80c10 0 10 14 0 14" />
  </g>
);
