import { Worker } from 'node:worker_threads';

export async function mapOnWorkers(script, items, workerData, size) {
  const results = new Array(items.length);
  let next = 0;
  const run = () =>
    new Promise((resolve, reject) => {
      const worker = new Worker(script, { workerData });
      let current;
      const feed = () => {
        if (next === items.length) {
          worker.removeAllListeners('exit');
          return void worker.terminate().then(resolve, reject);
        }
        current = next++;
        worker.postMessage(items[current]);
      };
      worker.on('message', (result) => {
        results[current] = result;
        feed();
      });
      worker.on('error', reject);
      worker.on('exit', (code) => reject(new Error(`a worker stopped with code ${code}`)));
      feed();
    });
  await Promise.all(Array.from({ length: Math.min(size, items.length) }, run));
  return results;
}
