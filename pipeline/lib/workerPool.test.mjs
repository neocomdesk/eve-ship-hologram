import { describe, expect, it } from 'vitest';
import { mapOnWorkers } from './workerPool.mjs';

const script = (body) => new URL(`data:text/javascript,${encodeURIComponent(body)}`);
const DOUBLE = script(`
  import { parentPort, workerData } from 'node:worker_threads';
  parentPort.on('message', (item) =>
    setTimeout(() => parentPort.postMessage(item * workerData.factor), item === 1 ? 50 : 0)
  );
`);

describe('mapOnWorkers', () => {
  it('returns results in the order of the items, whichever finishes first', async () => {
    expect(await mapOnWorkers(DOUBLE, [1, 2, 3, 4, 5], { factor: 2 }, 3)).toEqual([2, 4, 6, 8, 10]);
  });

  it('fails when a worker fails', async () => {
    const broken = script(`
      import { parentPort } from 'node:worker_threads';
      parentPort.on('message', () => { throw new Error('no such hull'); });
    `);
    await expect(mapOnWorkers(broken, ['a'], {}, 2)).rejects.toThrow('no such hull');
  });
});
