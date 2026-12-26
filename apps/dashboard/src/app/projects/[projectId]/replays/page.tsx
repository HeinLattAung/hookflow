import type { Metadata } from 'next';
import { Replays } from './replays';

export const metadata: Metadata = { title: 'Replays' };

export default function Page() {
  return <Replays />;
}
