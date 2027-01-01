import type { Metadata, Viewport } from 'next';
import {
  Noto_Sans_Myanmar,
  Radio_Canada,
  Radio_Canada_Big,
  Spline_Sans_Mono,
} from 'next/font/google';
import { headers } from 'next/headers';
import { SHOWCASE } from '@/lib/showcase';
import './globals.css';

const sans = Radio_Canada({
  variable: '--font-radio-canada',
  subsets: ['latin'],
});
const big = Radio_Canada_Big({
  variable: '--font-radio-canada-big',
  subsets: ['latin'],
  weight: '700',
});
// Many pages show no code, and it would delay their scripts.
const mono = Spline_Sans_Mono({
  variable: '--font-spline',
  subsets: ['latin'],
  weight: '400',
  preload: false,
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
  // The keyboard of a phone makes the page smaller instead of covering the
  // buttons of a dialog. Safari does not know this yet.
  interactiveWidget: 'resizes-content',
  themeColor: [
    { media: '(prefers-color-scheme: light)', color: '#2a3f9f' },
    { media: '(prefers-color-scheme: dark)', color: '#1a2766' },
  ],
};

export default async function RootLayout({ children }: LayoutProps<'/'>) {
  // Makes every page of the app at the time of the request, so that its scripts
  // get the nonce of that request.
  if (!SHOWCASE) await headers();
  return (
    <html
      lang="en"
      className={`${sans.variable} ${big.variable} ${mono.variable} ${myanmar.variable} antialiased`}
    >
      <body>
        {/* Its own layer, so menus and dialogs are always above it. */}
        <div className="isolate">{children}</div>
      </body>
    </html>
  );
}
