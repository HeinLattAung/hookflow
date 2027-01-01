// Adds the spoken narration to docs/media/demo.mp4: pnpm demo:voice.
// Needs ffmpeg, and PYTHON: a Python with the package chatterbox-tts. It and its
// model have the MIT license, so the result may be published, unlike the voices
// of macOS.
import { execFileSync } from 'node:child_process';
import { mkdirSync, renameSync, rmSync } from 'node:fs';
import { resolve } from 'node:path';

/** Seconds at which a caption appears in this recording. pnpm demo:record prints them. */
const lines: [at: number, text: string][] = [
  [0, 'HookFlow delivers webhooks, and loses none.'],
  [4, 'First, the idea. Every receiver is a shop on a street.'],
  [8.3, 'This one is closed, so nobody takes the webhook.'],
  [11.7, 'HookFlow waits, and knocks again.'],
  [16.1, 'Open again, and it is delivered.'],
  [18.8, 'Now the real app. HookFlow signs events and delivers them.'],
  [
    23.4,
    "Now the warehouse's server breaks. It answers every webhook with a four oh four.",
  ],
  [28.9, 'The dashboard shows that someone must act.'],
  [33.1, 'Every attempt is recorded, with its answer.'],
  [36.7, 'They fix their server. One click sends the webhook again.'],
  [42.5, 'Delivered.'],
  [45.4, 'Now a harder case. Our own worker dies in the middle of a delivery.'],
  [51.7, 'The webhook was sent, but nobody is left to save the answer.'],
  [55.9, 'A new worker starts, and waits for the old claim to run out.'],
  [60.1, 'Found. The result is unknown, so HookFlow sends it again.'],
  [65.1, 'It came twice, with the same event ID, so the copy can be ignored.'],
  [70.2, 'Sixteen thousand and one events. None lost.'],
];
const videoSeconds = 75.7;

const folder = resolve(import.meta.dirname, '../test-results/voice');
const video = resolve(import.meta.dirname, '../../docs/media/demo.mp4');
const output = process.env.OUTPUT ?? video;
rmSync(folder, { recursive: true, force: true });
mkdirSync(folder, { recursive: true });

const files = lines.map((_, index) => resolve(folder, `${index}.wav`));
const spoken = execFileSync(
  process.env.PYTHON ?? 'python3',
  [resolve(import.meta.dirname, 'speak.py')],
  {
    input: JSON.stringify(
      Object.fromEntries(lines.map(([, text], i) => [files[i], text])),
    ),
    encoding: 'utf8',
  },
);
const lengths = JSON.parse(spoken.trim().split('\n').at(-1)!) as number[];

const delays = lines.map(([at, text], index) => {
  const start = at + 0.2;
  const room = (lines[index + 1]?.[0] ?? videoSeconds) - start;
  const seconds = lengths[index]!;
  console.log(`${at}s: ${seconds.toFixed(1)} of ${room.toFixed(1)}s`);
  if (seconds > room) throw new Error(`Too long for its caption: ${text}`);
  return `[${index + 1}]adelay=${Math.round(start * 1000)}[a${index}]`;
});

const inputs = lines.map((_, index) => `[a${index}]`).join('');
const mix = `${delays.join(';')};${inputs}amix=${lines.length}:normalize=0,loudnorm=I=-16:TP=-1.5,aresample=48000,apad[voice]`;
const result = resolve(folder, 'demo.mp4');
const input = ['-y', '-v', 'error', '-i', video];
const sound = ['-filter_complex', mix, '-map', '0:v', '-map', '[voice]'];
sound.push('-shortest', '-c:v', 'copy', '-c:a', 'aac', '-b:a', '96k');
sound.push('-movflags', '+faststart');
const voices = files.flatMap((file) => ['-i', file]);
execFileSync('ffmpeg', [...input, ...voices, ...sound, result]);
renameSync(result, output);
