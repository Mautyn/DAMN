import { createLimiter, renderEffect, type EffectName } from './effects.js';
import type { TrackName } from './music.js';
import { SAMPLE_RATE } from './synth.js';

export type Channel = 'music' | 'effects';

/** Where an effect comes from. */
export interface Placement {
  /** 0 to 1. */
  volume: number;
  /** -1 is left and 1 is right. */
  pan: number;
}

const CROSSFADE_SECONDS = 1.5;
/** Repeated effects differ a little in pitch, or they would sound like a machine. */
const PITCH_SPREAD = 0.08;
/** What the browser accepts as a player action. A touch only counts once it ends. */
const ACTIONS = ['pointerdown', 'pointerup', 'keydown'] as const;

type Output = ReturnType<typeof createOutput>;

/**
 * Plays music and effects. Browsers forbid sound before the player does something, so until the
 * first click or key press this only remembers which music to play.
 */
export function createAudio() {
  const volumes: Record<Channel, number> = { music: 0.45, effects: 0.8 };
  let track: TrackName | null = null;
  let output: Output | null = null;

  const unlock = () => {
    if (!output) {
      output = createOutput(volumes);
      if (track) output.setMusic(track);
    }
    void output.context.resume();
    if (output.context.state === 'running')
      for (const action of ACTIONS) window.removeEventListener(action, unlock, true);
  };
  // Capturing, so that nothing in the page can stop the event before it gets here.
  for (const action of ACTIONS) window.addEventListener(action, unlock, true);

  return {
    /** Changes the music, unless it is already playing. */
    setMusic(name: TrackName) {
      if (name === track) return;
      track = name;
      output?.setMusic(name);
    },
    play(name: EffectName, placement: Placement = { volume: 1, pan: 0 }) {
      output?.play(name, placement);
    },
    /** From 0 to 1. */
    setVolume(channel: Channel, volume: number) {
      volumes[channel] = volume;
      output?.setVolume(channel, volume);
    },
  };
}

export type Audio = ReturnType<typeof createAudio>;

/**
 * Everything is computed beforehand and only played back here. A slow frame or a hidden tab
 * therefore cannot tear the sound, and a large fight costs next to nothing.
 */
function createOutput(volumes: Record<Channel, number>) {
  const context = new AudioContext();
  // Many effects at once add up to more than the speakers can play, which would crackle.
  const master = new DynamicsCompressorNode(context, {
    threshold: -12,
    knee: 6,
    ratio: 20,
    attack: 0.002,
    release: 0.15,
  });
  master.connect(context.destination);
  const channel = (name: Channel) => {
    const gain = new GainNode(context, { gain: volumes[name] });
    gain.connect(master);
    return gain;
  };
  const channels: Record<Channel, GainNode> = {
    music: channel('music'),
    effects: channel('effects'),
  };

  const toBuffer = (samples: Float32Array<ArrayBuffer>) => {
    const buffer = new AudioBuffer({ length: samples.length, sampleRate: SAMPLE_RATE });
    buffer.copyToChannel(samples, 0);
    return buffer;
  };
  // Computed when first heard. All monsters at once would hold up the first click.
  const effects = new Map<EffectName, AudioBuffer>();
  const effectBuffer = (name: EffectName) => {
    let buffer = effects.get(name);
    if (!buffer) effects.set(name, (buffer = toBuffer(renderEffect(name))));
    return buffer;
  };
  const allows = createLimiter();

  const tracks = new Map<TrackName, Promise<AudioBuffer>>();
  let wanted: TrackName | null = null;
  let current: { source: AudioBufferSourceNode; gain: GainNode } | null = null;

  function load(name: TrackName) {
    let buffer = tracks.get(name);
    if (!buffer) tracks.set(name, (buffer = computeTrack(name).then(toBuffer)));
    return buffer;
  }

  return {
    context,

    async setMusic(name: TrackName) {
      wanted = name;
      let buffer: AudioBuffer;
      try {
        buffer = await load(name);
      } catch (error) {
        // The game is playable without music.
        console.warn('No music:', error);
        return;
      }
      // The player may have moved on in the meantime.
      if (wanted !== name) return;

      const now = context.currentTime;
      const end = now + CROSSFADE_SECONDS;
      if (current) {
        const { gain, source } = current;
        gain.gain.cancelScheduledValues(now);
        gain.gain.setValueAtTime(gain.gain.value, now);
        gain.gain.linearRampToValueAtTime(0, end);
        source.stop(end);
      }
      const gain = new GainNode(context, { gain: 0 });
      gain.gain.setValueAtTime(0, now);
      gain.gain.linearRampToValueAtTime(1, end);
      const source = new AudioBufferSourceNode(context, { buffer, loop: true });
      source.connect(gain).connect(channels.music);
      source.start();
      current = { source, gain };
    },

    play(name: EffectName, { volume, pan }: Placement) {
      if (context.state !== 'running') return;
      const buffer = effectBuffer(name);
      const playbackRate = 1 + (Math.random() - 0.5) * PITCH_SPREAD;
      if (!allows(name, context.currentTime, buffer.duration / playbackRate)) return;
      const source = new AudioBufferSourceNode(context, { buffer, playbackRate });
      source
        .connect(new GainNode(context, { gain: volume }))
        .connect(new StereoPannerNode(context, { pan }))
        .connect(channels.effects);
      source.start();
    },

    setVolume(name: Channel, volume: number) {
      // Gradually, because a jump in volume clicks.
      channels[name].gain.setTargetAtTime(volume, context.currentTime, 0.02);
    },
  };
}

function computeTrack(name: TrackName) {
  const worker = new Worker(new URL('./musicWorker.ts', import.meta.url), { type: 'module' });
  return new Promise<Float32Array<ArrayBuffer>>((resolve, reject) => {
    worker.onmessage = ({ data }: MessageEvent<Float32Array<ArrayBuffer>>) => resolve(data);
    worker.onerror = ({ message }) => reject(new Error(message || 'The worker did not start'));
    worker.postMessage(name);
  }).finally(() => worker.terminate());
}
