import type { Metadata } from 'next';
import { Endpoints } from './endpoints';

export const metadata: Metadata = { title: 'Endpoints' };

export default function Page() {
  return <Endpoints />;
}
