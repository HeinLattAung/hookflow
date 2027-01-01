import { execFileSync } from 'node:child_process';
import { mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { setTimeout as sleep } from 'node:timers/promises';
import type { Locator, Page } from '@playwright/test';

interface Frame {
  time: number;
  file: string;
}

/** Records a page as a video, with captions and a visible mouse pointer. */
export async function startRecorder(page: Page, folder: string) {
  rmSync(folder, { recursive: true, force: true });
  mkdirSync(folder, { recursive: true });
  const frames: Frame[] = [];
  const speeds = [{ time: 0, speed: 1 }];

  const cdp = await page.context().newCDPSession(page);
  cdp.on('Page.screencastFrame', ({ data, metadata, sessionId }) => {
    const file = resolve(folder, `${frames.length}.png`);
    writeFileSync(file, data, 'base64');
    frames.push({ file, time: metadata.timestamp ?? Date.now() / 1000 });
    void cdp.send('Page.screencastFrameAck', { sessionId });
  });
  await cdp.send('Page.startScreencast', { format: 'png' });

  return {
    /** The recording from now on plays this much faster. */
    setSpeed: (speed: number) =>
      speeds.push({ time: Date.now() / 1000, speed }),

    async say(text: string, readingMs = 900 + text.length * 48) {
      await page.evaluate(showCaption, text);
      note(text);
      await sleep(readingMs);
    },

    async card(title: string, text: string, ms: number) {
      await page.evaluate(showCard, [title, text]);
      note(title);
      await sleep(ms);
      await page.evaluate(() => document.querySelector('#demo-card')?.remove());
    },

    async click(target: Locator) {
      await target.waitFor();
      const box = (await target.boundingBox())!;
      const x = box.x + Math.min(box.width / 2, 120);
      await page.mouse.move(x, box.y + box.height / 2, { steps: 30 });
      await sleep(350);
      await target.click({ position: { x: x - box.x, y: box.height / 2 } });
    },

    async save(name: string) {
      await cdp.send('Page.stopScreencast');
      const end = Date.now() / 1000;
      let total = 0;
      const list = frames.flatMap(({ file, time }, index) => {
        const seconds = playTime(time, frames[index + 1]?.time ?? end);
        total += seconds;
        return [`file '${file}'`, `duration ${seconds.toFixed(4)}`];
      });
      const listFile = resolve(folder, 'frames.txt');
      // ffmpeg ignores the last duration unless the frame comes once more. Then
      // it shows it twice, so the length is given too.
      writeFileSync(
        listFile,
        [...list, `file '${frames.at(-1)!.file}'`].join('\n'),
      );
      const input = ['-y', '-v', 'error', '-f', 'concat', '-safe', '0'];
      input.push('-i', listFile);
      const video = ['-c:v', 'libx264', '-crf', '20', '-preset', 'slow'];
      video.push('-pix_fmt', 'yuv420p', '-movflags', '+faststart');
      execFileSync('ffmpeg', [
        ...input,
        '-vf',
        'fps=30',
        '-t',
        total.toFixed(2),
        ...video,
        `${name}.mp4`,
      ]);
      const gif =
        'fps=8,scale=900:-1:flags=lanczos,split[a][b];' +
        '[a]palettegen=max_colors=96:stats_mode=diff[p];' +
        '[b][p]paletteuse=dither=none:diff_mode=rectangle';
      execFileSync('ffmpeg', [
        '-y',
        '-v',
        'error',
        '-i',
        `${name}.mp4`,
        '-vf',
        gif,
        `${name}.gif`,
      ]);
    },
  };

  /** Prints when it appears in the finished video, for the voice. */
  function note(text: string): void {
    const at = playTime(frames[0]?.time ?? Infinity, Date.now() / 1000);
    console.log(`${at.toFixed(1)}s: ${text}`);
  }

  function playTime(from: number, to: number): number {
    let seconds = 0;
    for (const [index, { time, speed }] of speeds.entries()) {
      const start = Math.max(from, time);
      const stop = Math.min(to, speeds[index + 1]?.time ?? Infinity);
      if (stop > start) seconds += (stop - start) / speed;
    }
    return seconds;
  }
}

/** Runs in the page, on every load. */
export function addPointer(): void {
  document.addEventListener('DOMContentLoaded', () => {
    const pointer = document.createElement('div');
    pointer.style.cssText =
      'position:fixed;z-index:9999;pointer-events:none;width:22px;height:22px;' +
      'margin:-11px;border-radius:50%;background:#0d163355;border:2px solid #fff;' +
      'box-shadow:0 0 0 1px #0d163388;left:-50px;transition:scale .12s';
    document.documentElement.append(pointer);
    addEventListener('mousemove', ({ clientX, clientY }) => {
      pointer.style.left = `${clientX}px`;
      pointer.style.top = `${clientY}px`;
    });
    addEventListener('mousedown', () => (pointer.style.scale = '.6'));
    addEventListener('mouseup', () => (pointer.style.scale = '1'));
  });
}

function showCaption(text: string): void {
  let caption = document.querySelector<HTMLElement>('#demo-caption');
  if (!caption) {
    caption = document.createElement('div');
    caption.id = 'demo-caption';
    caption.style.cssText =
      'position:fixed;z-index:9998;bottom:28px;left:50%;translate:-50%;' +
      'width:max-content;max-width:1000px;padding:14px 26px;border-radius:10px;' +
      'background:#0d1633;color:#fff;font:500 23px/1.35 var(--font-radio-canada);' +
      'text-align:center;pointer-events:none';
    document.documentElement.append(caption);
  }
  caption.textContent = text;
}

function showCard([title, text]: string[]): void {
  const card = document.createElement('div');
  card.id = 'demo-card';
  card.style.cssText =
    'position:fixed;inset:0;z-index:9999;display:grid;place-content:center;' +
    'gap:18px;padding:0 140px;background:#0d1633;color:#fff;' +
    'font:400 28px/1.45 var(--font-radio-canada);white-space:pre-line';
  const heading = document.createElement('strong');
  heading.style.cssText = 'font:700 72px/1.1 var(--font-radio-canada-big)';
  heading.textContent = title!;
  card.append(heading, text!);
  document.documentElement.append(card);
}
