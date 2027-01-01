import type { Role } from '@/lib/types';
import { Drawing, INK, LAMP, Letter, PAPER, RED, SKY } from './drawings';

// What stands in the heading of a single page. In a file of its own, because
// the overview does not need it.

const ICE = '#7fe7f2';
const SUN = '#ffd166';
const SIZE = 'h-28 max-sm:hidden lg:h-33';

/** Replays: what is going out again. */
export const Letters = () => (
  <Drawing viewBox="-2 24 108 108" className="h-24 max-sm:hidden lg:h-28">
    {(
      [
        [6, 100, SKY, -3],
        [54, 100, PAPER, 2],
        [16, 72, PAPER, 3],
        [60, 74, LAMP, -4],
        [34, 46, SKY, -2],
      ] as const
    ).map(([x, y, color, turn]) => (
      <Letter
        key={`${x} ${y}`}
        at={[x, y]}
        width={44}
        height={29}
        turn={turn}
        color={color}
      />
    ))}
  </Drawing>
);

/** API keys: they hang on a rail. */
export const Keys = () => (
  <Drawing viewBox="0 2 200 132" className={SIZE}>
    <path d="M10 14h180" strokeWidth="7" />
    <path d="M62 14v18M138 14v18" />
    <path d="M56 72h12v46H56zM68 92h12v9H68zM68 106h15v9H68z" fill={SUN} />
    <circle cx="62" cy="52" r="21" fill={SUN} />
    <path
      d="M132 72h12v46h-12zM144 88h14v9h-14zM144 104h11v9h-11z"
      fill={ICE}
    />
    <circle cx="138" cy="52" r="21" fill={ICE} />
    <circle cx="62" cy="52" r="8" fill={PAPER} />
    <circle cx="138" cy="52" r="8" fill={PAPER} />
  </Drawing>
);

const CAPS: [role: Role, color: string][] = [
  ['owner', RED],
  ['admin', '#8f9be0'],
  ['developer', ICE],
  ['viewer', PAPER],
];
const CAP = 'M58 11C60-4 82-6 86 9l10 3c-12 2-26 2-38-1z';

/** Members: everyone has a cap in the colour of the role. */
export const Caps = () => (
  <Drawing viewBox="0 24 330 110" className={SIZE}>
    <path d="M4 40h322" strokeWidth="7" />
    {CAPS.map(([role, color], index) => (
      <g key={role} transform={`translate(${index * 82} 0)`}>
        <path d="M44 40v22" />
        <path
          d={CAP}
          fill={color}
          strokeWidth="2.4"
          transform="translate(-66 78) scale(1.5)"
        />
      </g>
    ))}
  </Drawing>
);

/** In the row of a member. */
export const Cap = ({ role }: { role: Role }) => (
  <Drawing viewBox="54 -5 46 22" className="w-11">
    <path
      d={CAP}
      strokeWidth="2.5"
      fill={CAPS.find(([name]) => name === role)![1]}
    />
  </Drawing>
);

/** Audit log: everything is written down in a book. */
export const Book = () => (
  <Drawing viewBox="6 4 212 130" className={SIZE}>
    <path
      d="M8 34c34-14 70-12 102 6 32-18 68-20 102-6v88c-34-12-70-10-102 6-32-16-68-18-102-6z"
      fill={PAPER}
    />
    <path d="M110 40v88" />
    <path
      d="M26 54c22-6 44-5 66 3M26 72c22-6 44-5 66 3M26 90c22-6 36-5 48-2M128 57c22-8 44-9 66-3M128 75c22-8 36-9 46-6"
      strokeWidth="2.5"
    />
    <path d="M150 96 204 10l10 7-54 85-13 7z" fill={SUN} />
  </Drawing>
);

const LENGTH = 16;

/** Settings: the name of the project. */
export function Signpost({ name }: { name: string }) {
  const letters = Array.from(name);
  return (
    <Drawing viewBox="10 12 246 120" className={SIZE}>
      <path d="M130 62v68" strokeWidth="9" />
      <path d="M14 16h212l26 24-26 24H14z" fill={ICE} />
      <text
        x="124"
        y="47"
        textAnchor="middle"
        fontSize="21"
        fontWeight="600"
        fill={INK}
        stroke="none"
      >
        {letters.length > LENGTH
          ? `${letters
              .slice(0, LENGTH - 1)
              .join('')
              .trimEnd()}…`
          : name}
      </text>
    </Drawing>
  );
}
