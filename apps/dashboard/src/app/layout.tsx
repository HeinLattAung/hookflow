import type { Metadata, Viewport } from 'next';
import {
  Noto_Sans_Myanmar,
  Radio_Canada,
  Spline_Sans_Mono,
} from 'next/font/google';
import { Providers } from '@/components/providers';
import './globals.css';

const sans = Radio_Canada({
  variable: '--font-radio-canada',
  subsets: ['latin'],
});
const mono = Spline_Sans_Mono({
  variable: '--font-spline',
  subsets: ['latin'],
});
// For Burmese names. The browser loads it only when a page has such letters.
const myanmar = Noto_Sans_Myanmar({
  variable: '--font-myanmar',
  subsets: ['myanmar'],
  preload: false,
});

export const metadata: Metadata = {
  title: { default: 'HookFlow', template: '%s | HookFlow' },
  description: 'Reliable webhook delivery infrastructure for developers',
};

/** The bar of a phone's browser continues the top bar: `frame` in DESIGN.md. */
export const viewport: Viewport = {
  themeColor: [
    { media: '(prefers-color-scheme: light)', color: '#1a2450' },
    { media: '(prefers-color-scheme: dark)', color: '#0c1020' },
  ],
};

export default function RootLayout({ children }: LayoutProps<'/'>) {
  return (
    <html
      lang="en"
      className={`${sans.variable} ${mono.variable} ${myanmar.variable} antialiased`}
    >
      <body>
        <Providers>
          {/* Its own layer, so menus and dialogs are always above it. */}
          <div className="isolate">{children}</div>
        </Providers>
      </body>
    </html>
  );
}
