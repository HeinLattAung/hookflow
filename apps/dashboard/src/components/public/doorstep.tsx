import { INK, Pigeon, PostOffice } from '../drawings';
import { HILL, Sky } from './night-sky';

/** The post office at night, beside the sign-in form. */
export const Doorstep = () => (
  <svg
    viewBox="0 -110 640 412"
    preserveAspectRatio="xMidYMax meet"
    aria-hidden
    data-marks
    // The hill and the road go on to the edges of whatever holds this.
    className="block max-h-[54dvh] w-full overflow-visible"
  >
    <path
      d="M-200 300C40 120 420 70 680 190c200 90 500 60 1400 110z"
      fill={HILL}
    />
    <Sky
      moon={[560, -60, 34]}
      stars={[
        [60, 20, 3],
        [200, 70, 2.5],
        [290, -30, 2.5],
        [420, -10, 2],
        [610, 60, 2.5],
        [110, 150, 2],
      ]}
    />
    <PostOffice place={[328, 10, 192, 280]} />
    <Pigeon place={[169, 209, 130, 83]} />
    <path d="M-2000 295h5000" stroke={INK} strokeWidth="14" />
  </svg>
);
