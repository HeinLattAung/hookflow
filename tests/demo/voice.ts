// Adds the spoken narration to docs/media/demo.mp4: pnpm demo:voice.
// Needs ffmpeg, and KOKORO: a folder outside the project with kokoro-js in
// node_modules and its model in model/. Both are Apache 2.0, so the result may
// be published, unlike the voices of macOS.
import { execFileSync } from 'node:child_process';
import { mkdirSync, renameSync, rmSync } from 'node:fs';
import { createRequire } from 'node:module';
import { resolve } from 'node:path';

interface Audio {
  audio: Float32Array;
  sampling_rate: number;
  save(file: string): Promise<void>;
}
interface Voice {
  generate(text: string, options: { voice: string }): Promise<Audio>;
}

/** Seconds at which a caption appears in this recording. Measure them again after a new one. */
const lines: [at: number, text: string][] = [
  [0, 'HookFlow delivers webhooks, and loses none when something breaks.'],
  [4, 'A shop sends events. HookFlow signs them and delivers them.'],
  [
    7.8,
    "Now the warehouse's server breaks. It answers every webhook with a four oh four.",
  ],
  [15.3, 'The dashboard shows that someone must act.'],
  [19.4, 'Every attempt is recorded, with the answer that came back.'],
  [23.1, 'They fix their server. One click sends the webhook again.'],
  [28.9, 'Delivered.'],
  [31.8, 'Now a harder case. Our own worker dies in the middle of a delivery.'],
  [38, 'The webhook was sent, but nobody is left to save the answer.'],
  [42.2, 'A new worker starts, and waits for the old claim to run out.'],
  [46.4, 'Found. The result is unknown, so HookFlow sends it again.'],
  [
    52.4,
    'Delivered twice, with the same event ID, so the receiver can ignore the copy.',
  ],
  [57.5, 'Sixteen thousand and one events. None lost. Eighteen arrived twice.'],
];
const videoSeconds = 62.9;
const voice = process.env.VOICE ?? 'af_heart';

const kokoro = process.env.KOKORO;
if (!kokoro) throw new Error('Set KOKORO, see the top of this file');
const folder = resolve(import.meta.dirname, '../test-results/voice');
const video = resolve(import.meta.dirname, '../../docs/media/demo.mp4');
const output = process.env.OUTPUT ?? video;
rmSync(folder, { recursive: true, force: true });
mkdirSync(folder, { recursive: true });

const load = createRequire(resolve(kokoro, 'package.json'));
const { env } = createRequire(load.resolve('kokoro-js'))(
  '@huggingface/transformers',
);
env.localModelPath = resolve(kokoro, 'model');
env.allowRemoteModels = false;
const { KokoroTTS } = load('kokoro-js');
const speaker = (await KokoroTTS.from_pretrained(
  'onnx-community/Kokoro-82M-v1.0-ONNX',
  { dtype: 'fp32', device: 'cpu' },
)) as Voice;

const files: string[] = [];
const delays: string[] = [];
for (const [index, [at, text]] of lines.entries()) {
  const start = at + 0.2;
  const room = (lines[index + 1]?.[0] ?? videoSeconds) - start;
  const spoken = await speaker.generate(text, { voice });
  // The voice leaves silence around every line.
  const loud = (sample: number) => Math.abs(sample) > 0.01;
  spoken.audio = spoken.audio.slice(
    spoken.audio.findIndex(loud),
    spoken.audio.findLastIndex(loud) + spoken.sampling_rate * 0.1,
  );
  const seconds = spoken.audio.length / spoken.sampling_rate;
  if (seconds > room) throw new Error(`Too long for its caption: ${text}`);
  const file = resolve(folder, `${index}.wav`);
  await spoken.save(file);
  files.push('-i', file);
  delays.push(`[${index + 1}]adelay=${Math.round(start * 1000)}[a${index}]`);
  console.log(`${at}s: ${seconds.toFixed(1)} of ${room.toFixed(1)}s`);
}

const inputs = lines.map((_, index) => `[a${index}]`).join('');
const mix = `${delays.join(';')};${inputs}amix=${lines.length}:normalize=0,loudnorm=I=-16:TP=-1.5,aresample=48000,apad[voice]`;
const result = resolve(folder, 'demo.mp4');
const input = ['-y', '-v', 'error', '-i', video];
const sound = ['-filter_complex', mix, '-map', '0:v', '-map', '[voice]'];
sound.push('-shortest', '-c:v', 'copy', '-c:a', 'aac', '-b:a', '96k');
sound.push('-movflags', '+faststart');
execFileSync('ffmpeg', [...input, ...files, ...sound, result]);
renameSync(result, output);
