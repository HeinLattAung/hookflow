import type { Metadata } from 'next';
import { Deliveries } from './deliveries';

export const metadata: Metadata = { title: 'Deliveries' };

export default function Page() {
  return <Deliveries />;
}
