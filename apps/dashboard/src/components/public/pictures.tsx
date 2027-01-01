import type { CSSProperties } from 'react';
import { Drawing, INK, PAPER, RED } from '../drawings';

/** When each attempt comes, and the room before its door. */
const KNOCKS: [time: string, room: number][] = [
  ['now', 0],
  ['5 s', 1],
  ['30 s', 2.2],
  ['2 min', 4],
  ['10 min', 8],
];
const DOOR = 'w-[clamp(2.375rem,6vw,4.75rem)]';

/** Five attempts at one door. The last one finds it open. */
export const Knocks = () => (
  <ol aria-label="The wait before each attempt" className="flex">
    {KNOCKS.map(([time, room], index) => (
      <li
        key={time}
        className="[flex:var(--room)_0_auto]"
        style={{ '--room': room } as CSSProperties}
      >
        <div className="roadside">
          <Drawing viewBox="2 2 52 86" className={`ml-auto ${DOOR}`}>
            {index < KNOCKS.length - 1 ? (
              <>
                <path d="M4 4h48v84H4z" fill="#a9b2cc" />
                <path
                  d="M4 18h48M4 32h48M4 46h48M4 60h48M4 74h48"
                  strokeWidth="2.5"
                />
              </>
            ) : (
              <>
                <path d="M4 4h48v84H4z" fill="#ffd166" />
                <path d="m4 4 28 10v84L4 88z" fill="#8f9be0" />
                <circle cx="26" cy="54" r="2.5" fill={INK} />
              </>
            )}
          </Drawing>
        </div>
        <span
          className={`mt-3 ml-auto flex justify-center text-small font-semibold whitespace-nowrap sm:text-lead ${DOOR}`}
        >
          {time}
        </span>
      </li>
    ))}
  </ol>
);

/** A letter with the seal of HookFlow. */
export const SealedLetter = ({ className }: { className: string }) => (
  <Drawing viewBox="22 16 470 298" className={className}>
    <g transform="rotate(-4 260 165)" strokeWidth="4">
      <path d="M40 50h430v240H40z" fill="#bfeaf5" />
      <path d="m40 50 215 138L470 50" fill="#7fe7f2" />
      <path d="m40 290 160-136m270 136L310 154" />
      <circle cx="255" cy="186" r="47" fill={RED} />
      <circle cx="255" cy="186" r="36" stroke="#8f1526" strokeWidth="3" />
    </g>
    <path
      d="M6 3v10a6 6 0 0 0 12 0V6m-4.5 3.5L18 5l4.5 4.5"
      transform="translate(227 154) scale(2.5)"
      stroke={PAPER}
      strokeWidth="2.6"
    />
  </Drawing>
);
