import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { runInNewContext } from 'node:vm';

const source = readFileSync(new URL('../public/mic-processor.js', import.meta.url), 'utf8');

test('preserves consecutive 40 ms microphone frames at supported sample rates', () => {
  for (const sampleRate of [16000, 44100, 48000]) {
    const frames = [];
    let Processor;
    runInNewContext(source, {
      sampleRate,
      AudioWorkletProcessor: class {
        port = {
          postMessage(message, transfer) {
            frames.push(structuredClone(message, { transfer }));
          },
        };
      },
      registerProcessor(name, implementation) {
        assert.equal(name, 'mic-processor');
        Processor = implementation;
      },
    });

    const microphone = new Processor();
    const frameLength = sampleRate * 0.04;
    const samples = Float32Array.from({ length: 3 * frameLength + 17 }, (_, index) => index);
    for (let index = 0; index < samples.length; index += 128) {
      microphone.process([[samples.subarray(index, index + 128)]]);
    }
    assert.equal(frames.length, 3);
    for (const [index, frame] of frames.entries()) {
      assert.equal(frame.type, 'audio');
      assert.deepEqual(
        frame.data,
        samples.subarray(index * frameLength, (index + 1) * frameLength),
      );
    }
  }
});
