import { createHash } from 'node:crypto';
import { strFromU8, strToU8, unzipSync, zipSync } from 'fflate';
import { describe, expect, it } from 'vitest';
import { encodeWav } from '../audio/studioDsp';
import { DEFAULT_AUDIO, parseAudioSettings } from './audioSettings';
import { readIR } from '../audio/cabinetIR';
import { toneOf } from '../audio/fx';
import { packBackup, readBackup, type Snapshot } from './backup';
import { DEFAULT_PREFS } from './prefs';

function fixture(): Snapshot {
  const wav = encodeWav(new Float32Array([0.5, -0.5]), 48000);
  const bytes = wav.byteLength;
  return {
    settings: {
      'gt-trainer.prefs.v1': JSON.stringify(DEFAULT_PREFS),
      'gt-trainer.audio.v1': JSON.stringify(DEFAULT_AUDIO),
      'gt-trainer.phrases.v1': '{"version":1,"current":null,"practised":["lesson"]}',
      'gt-trainer.harmony.v1': '{"version":1,"current":"test","clean":{"test":60}}',
      'gt-trainer.jam.v1': '{"version":1,"items":[]}'
    },
    attempts: [{ id: 3, runId: 'r', time: 4, note: 'C', expectedMidi: 60, questionType: 'mixed', input: 'listen', timed: false, outcome: 'correct', reactionMs: 42 }],
    practiceLog: [{ id: 'goal', kind: 'ear', startedAt: 1, completedAt: 5, total: 5, correct: 4, averageMs: null, misses: ['C'], focus: null }],
    recordings: [{ id: 2, name: '练习', kind: 'take', createdAt: 1, seconds: 2 / 48000, sampleRate: 48000, peakDb: -6, peaks: [0.5], bytes }],
    recordingAudio: [{ id: 2, wav }],
    songs: [{
      id: 8, name: 'song', createdAt: 10, bytes, bpm: 100, beatsPerBar: 4, offset: 0, tonic: 'C', mode: 'major', voicing: 'triad',
      chart: ['I', null], repeat: true, source: null, stems: [{ name: 'guitar', role: 'guitar', volume: 0.8, solo: false, muted: false, bytes }]
    }],
    songFiles: [{ id: 5, songId: 8, index: 0, name: 'guitar.wav', type: 'audio/wav', data: wav.slice(0) }]
  };
}

async function modified(edit: (manifest: Snapshot & { version: number }) => void) {
  const files = unzipSync(new Uint8Array(await (await packBackup(fixture())).arrayBuffer()));
  const manifest = JSON.parse(strFromU8(files['manifest.json']!));
  edit(manifest);
  files['manifest.json'] = strToU8(JSON.stringify(manifest));
  files['manifest.sha256'] = strToU8(createHash('sha256').update(files['manifest.json']).digest('hex'));
  return new Blob([zipSync(files, { level: 0 })]);
}

describe('local backup', () => {
  it('restores active and saved IRs and rejects corrupt embedded PCM', async () => {
    const data = fixture();
    const ir = readIR(encodeWav(Float32Array.of(1, 0, -0.25), 48000));
    const amp = { ...DEFAULT_AUDIO.amp, ir };
    const settings = { ...DEFAULT_AUDIO, amp, customPresets: [{ id: 'custom-1', name: 'IR', amp: toneOf(amp) }] };
    data.settings['gt-trainer.audio.v1'] = JSON.stringify(settings);
    const restored = await readBackup(await packBackup(data));
    expect(parseAudioSettings(restored.data.settings['gt-trainer.audio.v1']!)).toEqual(settings);
    await expect(readBackup(await modified(m => {
      m.settings['gt-trainer.audio.v1'] = JSON.stringify({ ...settings, amp: { ...amp, ir: { ...ir, pcm: 'invalid!' } } });
    }))).rejects.toMatchObject({ reason: 'invalid' });
  });
  it('round-trips the six stores, including original audio, ids and all local preferences', async () => {
    const data = fixture();
    const restored = await readBackup(await packBackup(data));
    expect(restored.data).toMatchObject(data);
    expect(new Uint8Array(restored.data.recordingAudio[0]!.wav)).toEqual(new Uint8Array(data.recordingAudio[0]!.wav));
    expect(new Uint8Array(restored.data.songFiles[0]!.data)).toEqual(new Uint8Array(data.songFiles[0]!.data));
  });

  it('rejects unsupported versions and invalid rows even with a correct manifest checksum', async () => {
    await expect(readBackup(await modified(m => { m.version++; }))).rejects.toMatchObject({ reason: 'version' });
    for (const change of [
      (m: Snapshot) => { m.attempts.push(m.attempts[0]!); },
      (m: Snapshot) => { m.practiceLog[0]!.completedAt = 1e20; },
      (m: Snapshot) => { m.settings.unrelated = 'null'; },
      (m: Snapshot) => { m.recordings[0]!.sampleRate = 8000; },
      (m: Snapshot) => { m.songFiles[0]!.songId = 7; },
      (m: Snapshot) => { m.songs[0]!.chart = ['unknown']; },
      (m: Snapshot) => { m.songs[0]!.stems[0]!.bytes++; }
    ]) await expect(readBackup(await modified(change))).rejects.toMatchObject({ reason: 'invalid' });
  });

  it('rejects a damaged or missing audio entry and unrelated archives', async () => {
    const files = unzipSync(new Uint8Array(await (await packBackup(fixture())).arrayBuffer()));
    files['stems/5.bin']![45] = 0;
    await expect(readBackup(new Blob([zipSync(files, { level: 0 })]))).rejects.toMatchObject({ reason: 'invalid' });
    delete files['stems/5.bin'];
    await expect(readBackup(new Blob([zipSync(files, { level: 0 })]))).rejects.toMatchObject({ reason: 'invalid' });
    await expect(readBackup(new Blob(['not zip']))).rejects.toMatchObject({ reason: 'invalid' });
  });
});
