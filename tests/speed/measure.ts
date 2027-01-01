import type { Page } from '@playwright/test';

/** How much slower the page runs, like on a cheap computer or phone. */
const SLOWER = 4;
/** What Lighthouse uses for phones: 1.6 Mbit a second. */
const SLOW_4G = {
  offline: false,
  latency: 150,
  downloadThroughput: (1.6 * 1024 * 1024) / 8,
  uploadThroughput: (750 * 1024) / 8,
};

const NO_LIMIT = {
  offline: false,
  latency: 0,
  downloadThroughput: -1,
  uploadThroughput: -1,
};

interface Shift extends PerformanceEntry {
  value: number;
  hadRecentInput: boolean;
}

/** Slows the processor and collects what the browser reports about each page. */
export async function watch(page: Page) {
  const cdp = await page.context().newCDPSession(page);
  await cdp.send('Network.enable');
  await cdp.send('Emulation.setCPUThrottlingRate', { rate: SLOWER });
  const scripts = new Set<string>();
  let bytes = { all: 0, scripts: 0 };
  cdp.on('Network.responseReceived', ({ requestId, type }) => {
    if (type === 'Script') scripts.add(requestId);
  });
  cdp.on('Network.loadingFinished', ({ requestId, encodedDataLength }) => {
    bytes.all += encodedDataLength;
    if (scripts.has(requestId)) bytes.scripts += encodedDataLength;
  });
  await page.addInitScript(() => {
    const seen = { largest: 0, shift: 0, blocked: 0 };
    Object.assign(window, { seen });
    const observe = (type: string, add: (entry: PerformanceEntry) => void) =>
      new PerformanceObserver((list) => list.getEntries().forEach(add)).observe(
        { type, buffered: true },
      );
    observe('largest-contentful-paint', ({ startTime }) => {
      seen.largest = startTime;
    });
    observe('layout-shift', (entry) => {
      const { value, hadRecentInput } = entry as Shift;
      if (!hadRecentInput) seen.shift += value;
    });
    // What a task takes beyond 50 ms is time in which a click has to wait.
    observe('longtask', ({ duration }) => {
      seen.blocked += duration - 50;
    });
  });

  return {
    /** Opens a page as on a first visit, with nothing in the cache. */
    async load(path: string, ready: () => Promise<unknown>) {
      await cdp.send('Network.clearBrowserCache');
      bytes = { all: 0, scripts: 0 };
      await cdp.send('Network.emulateNetworkConditions', SLOW_4G);
      await page.goto(path);
      await ready();
      const readyMs = await page.evaluate(() => performance.now());
      const early = bytes.scripts;
      await cdp.send('Network.emulateNetworkConditions', NO_LIMIT);
      // The dialogs and menus come 2 seconds after the page, also when the
      // network was quiet before.
      await page.waitForTimeout(2500);
      await page.waitForLoadState('networkidle');
      const seen = await page.evaluate(
        () =>
          (
            window as unknown as {
              seen: { largest: number; shift: number; blocked: number };
            }
          ).seen,
      );
      return {
        'all KB': Math.round(bytes.all / 1024),
        // Before the page can be used. The rest comes when nobody waits for it.
        'first scripts KB': Math.round(early / 1024),
        'script KB': Math.round(bytes.scripts / 1024),
        'ready ms': Math.round(readyMs),
        'largest ms': Math.round(seen.largest),
        'blocked ms': Math.round(seen.blocked),
        shift: Number(seen.shift.toFixed(3)),
      };
    },
  };
}

/** Does something and measures every frame until shortly after it. */
export async function frames(page: Page, act: () => Promise<unknown>) {
  await page.evaluate(() => {
    const times: number[] = [];
    const state = { times, slowest: 0, stop: false };
    Object.assign(window, { frames: state });
    new PerformanceObserver((list) => {
      for (const { duration } of list.getEntries()) {
        state.slowest = Math.max(state.slowest, duration);
      }
    }).observe({
      type: 'event',
      durationThreshold: 16,
    } as PerformanceObserverInit);
    const tick = (time: number) => {
      times.push(time);
      if (!state.stop) requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  });
  await act();
  await page.waitForTimeout(400);
  const { times, slowest } = await page.evaluate(() => {
    const { frames } = window as unknown as {
      frames: { times: number[]; slowest: number; stop: boolean };
    };
    frames.stop = true;
    return frames;
  });
  const gaps = times.slice(1).map((time, index) => time - times[index]!);
  return {
    frames: gaps.length,
    // 60 frames a second are 16.7 ms each. More than 25 means one was left out.
    'late %': Number(
      ((gaps.filter((gap) => gap > 25).length / gaps.length) * 100).toFixed(1),
    ),
    'longest ms': Math.round(Math.max(...gaps)),
    'answer ms': Math.round(slowest),
  };
}
