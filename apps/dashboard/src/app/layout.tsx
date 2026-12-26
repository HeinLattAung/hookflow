import type { Metadata } from 'next';
import { Schibsted_Grotesk, Spline_Sans_Mono } from 'next/font/google';
import { Providers } from '@/components/providers';
import './globals.css';

const sans = Schibsted_Grotesk({
  variable: '--font-schibsted',
  subsets: ['latin'],
});
const mono = Spline_Sans_Mono({
  variable: '--font-spline',
  subsets: ['latin'],
});

export const metadata: Metadata = {
  title: { default: 'HookFlow', template: '%s | HookFlow' },
  description: 'Reliable webhook delivery infrastructure for developers',
};

export default function RootLayout({ children }: LayoutProps<'/'>) {
  return (
    <html lang="en" className={`${sans.variable} ${mono.variable} antialiased`}>
      <body>
        <Providers>{children}</Providers>
      </body>
    </html>
  );
}
