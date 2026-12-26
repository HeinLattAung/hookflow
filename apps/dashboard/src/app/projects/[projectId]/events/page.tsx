import type { Metadata } from 'next';
import { NothingPicked } from '@/components/split';

export const metadata: Metadata = { title: 'Events' };

export default function Page() {
  return (
    <NothingPicked title="Pick an event to see its data and where it went" />
  );
}
