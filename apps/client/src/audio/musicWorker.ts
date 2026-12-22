import { renderTrack, type TrackName } from './music.js';

// A track takes too long to compute between two frames of the game.
self.onmessage = ({ data }: MessageEvent<TrackName>) => {
  const samples = renderTrack(data);
  self.postMessage(samples, { transfer: [samples.buffer] });
};
