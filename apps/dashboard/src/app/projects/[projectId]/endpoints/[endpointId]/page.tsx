import type { Metadata } from 'next';
import { EndpointPage } from './endpoint';

export const metadata: Metadata = { title: 'Endpoint' };

export default function Page() {
  return <EndpointPage />;
}
