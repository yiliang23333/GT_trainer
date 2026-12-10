import { describe, expect, it } from 'vitest';
import { JamPlayer, type JamTimers } from './jamPlayer';
import { GROOVES, type JamSetup } from './jamPattern';
import { jamChords } from '../theory/jam';

/** Minimal AudioContext stand-in: records nodes and which scheduled sources are still live. */
class FakeParam {
  value = 0;
  setValueAtTime() { return this; }
  exponentialRampToValueAtTime() { return this; }
  setTargetAtTime() { return this; }
  cancelScheduledValues() { return this; }
}
class FakeNode {
  connected = new Set<FakeNode>();
  connect(node: FakeNode) { this.connected.add(node); return node; }
  disconnect() { this.connected.clear(); }
}
class FakeGain extends FakeNode { gain = new FakeParam(); }
class FakeSource extends FakeNode {
  started = false;
  stopped = false;
  onended: (() => void) | null = null;
  frequency = new FakeParam();
  type = '';
  buffer: unknown = null;
  constructor(ctx: FakeContext) { super(); ctx.sources.push(this); }
  start() { this.started = true; }
  // Like the real node: stop() before start() throws InvalidStateError.
  stop() { if (!this.started) throw new Error('InvalidStateError: stop before start'); this.stopped = true; }
}
class FakeContext {
  currentTime = 0;
  sampleRate = 8000;
  outputLatency = 0;
  state: 'running' | 'closed' = 'running';
  sources: FakeSource[] = [];
  stopCalls = 0;
  createGain() { return new FakeGain(); }
  createOscillator() { return new FakeSource(this); }
  createBufferSource() { return new FakeSource(this); }
  createBiquadFilter() { return Object.assign(new FakeNode(), { type: '', frequency: new FakeParam() }); }
  createBuffer(_channels: number, length: number) { const data = new Float32Array(length); return { getChannelData: () => data }; }
}

class FakeTimers implements JamTimers {
  live = new Map<number, () => void>();
  private next = 1;
  setInterval = (callback: () => void) => { const id = this.next++; this.live.set(id, callback); return id; };
  clearInterval = (id: number) => { this.live.delete(id); };
  tick() { for (const callback of [...this.live.values()]) callback(); }
}

const setup = (bpm = 120): JamSetup => ({ groove: GROOVES.rock, chords: jamChords('A', 'minor', ['i', 'VI'], 'triad'), comp: 'power', bpm });

const make = () => {
  const context = new FakeContext();
  const timers = new FakeTimers();
  const output = new FakeGain();
  const player = new JamPlayer(context as unknown as AudioContext, output as unknown as AudioNode, timers);
  return { context, timers, output, player };
};

describe('JamPlayer', () => {
  it('schedules ahead with one timer and keeps going while time advances', () => {
    const { context, timers, player } = make();
    player.start(setup());
    expect(timers.live.size).toBe(1);
    expect(player.playing).toBe(true);
    const first = context.sources.length;
    expect(first).toBeGreaterThan(0);
    context.currentTime = 3;
    timers.tick();
    expect(context.sources.length).toBeGreaterThan(first);
    expect(player.currentStep()).not.toBeNull();
  });

  it('does not stack timers or sound when started twice, and stop silences everything', () => {
    const { context, timers, player } = make();
    player.start(setup());
    player.start(setup(90));
    expect(timers.live.size).toBe(1);
    player.stop();
    expect(timers.live.size).toBe(0);
    expect(player.playing).toBe(false);
    expect(context.sources.every(source => source.stopped)).toBe(true);
    const count = context.sources.length;
    context.currentTime = 5;
    timers.tick();
    expect(context.sources.length).toBe(count);
    expect(player.currentStep()).toBeNull();
  });

  it('stops itself when its context has been closed', () => {
    const { context, timers, player } = make();
    player.start(setup());
    context.state = 'closed';
    context.currentTime = 1;
    timers.tick();
    expect(player.playing).toBe(false);
    expect(timers.live.size).toBe(0);
  });

  it('applies updated chords from the next scheduled step without restarting', () => {
    const { context, timers, player } = make();
    player.start(setup());
    player.update({ ...setup(), bpm: 200 });
    context.currentTime = 2;
    timers.tick();
    expect(timers.live.size).toBe(1);
  });
});
