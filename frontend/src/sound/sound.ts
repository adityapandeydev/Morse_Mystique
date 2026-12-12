/** A stretch of tone, in seconds from the start of the sound. */
export type Mark = [start: number, end: number];

export interface Sound {
  buffer: AudioBuffer;
  marks: Mark[];
}

const FRAME = 0.005; // seconds of audio checked at a time
const TONE_LEVEL = 0.05;

/** Finds where a Morse recording is sounding, so that light can follow it. */
export function findMarks(samples: Float32Array, sampleRate: number): Mark[] {
  const size = Math.round(sampleRate * FRAME);
  const marks: Mark[] = [];
  let start = -1;
  for (let at = 0; at < samples.length; at += size) {
    const on = samples.subarray(at, at + size).some((s) => Math.abs(s) > TONE_LEVEL);
    if (on && start < 0) start = at;
    if (!on && start >= 0) {
      marks.push([start / sampleRate, at / sampleRate]);
      start = -1;
    }
  }
  if (start >= 0) marks.push([start / sampleRate, samples.length / sampleRate]);
  return marks;
}

let shared: AudioContext | undefined;

/** Browsers only allow sound after a tap, so call this while handling one. */
export function wakeAudio() {
  shared ??= new AudioContext();
  void shared.resume();
  // Lets iPhones play with the ring switch on silent.
  const session = (navigator as { audioSession?: { type: string } }).audioSession;
  if (session) session.type = "playback";
  return shared;
}

export async function decode(wav: ArrayBuffer): Promise<Sound> {
  const buffer = await wakeAudio().decodeAudioData(wav);
  return { buffer, marks: findMarks(buffer.getChannelData(0), buffer.sampleRate) };
}

/** "OK" in Morse, for checking the volume before a watch. */
export async function soundCheck(): Promise<Sound> {
  const context = wakeAudio();
  const dit = 0.12;
  const marks: Mark[] = [];
  let at = 0.1;
  for (const letter of ["---", "-.-"]) {
    for (const mark of letter) {
      const length = mark === "-" ? 3 * dit : dit;
      marks.push([at, at + length]);
      at += length + dit;
    }
    at += 2 * dit;
  }
  const buffer = context.createBuffer(1, Math.ceil(at * context.sampleRate), context.sampleRate);
  const samples = buffer.getChannelData(0);
  for (const [start, end] of marks) {
    for (let i = Math.ceil(start * context.sampleRate); i < end * context.sampleRate; i++) {
      const t = i / context.sampleRate;
      const envelope = Math.min(1, (t - start) / 0.005, (end - t) / 0.005);
      samples[i] = 0.6 * envelope * Math.sin(2 * Math.PI * 620 * t);
    }
  }
  return { buffer, marks };
}

/**
 * Plays until the end or until aborted. Every frame, onFrame gets how far along
 * the sound is (0 to 1) and whether the tone is sounding.
 */
export function play(
  { buffer, marks }: Sound,
  abort: AbortSignal,
  onFrame: (progress: number, lit: boolean) => void,
): Promise<void> {
  const context = wakeAudio();
  const source = context.createBufferSource();
  source.buffer = buffer;
  source.connect(context.destination);

  return new Promise((resolve) => {
    const startedAt = context.currentTime;
    let frame = requestAnimationFrame(function draw() {
      const t = context.currentTime - startedAt;
      onFrame(
        Math.min(1, t / buffer.duration),
        marks.some(([start, end]) => t >= start && t < end),
      );
      frame = requestAnimationFrame(draw);
    });
    const stop = () => source.stop();
    source.onended = () => {
      cancelAnimationFrame(frame);
      abort.removeEventListener("abort", stop);
      source.disconnect();
      resolve();
    };
    abort.addEventListener("abort", stop);
    source.start();
  });
}
