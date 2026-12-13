import { rename, writeFile } from 'node:fs/promises';
import { threadId } from 'node:worker_threads';

export async function writeAtomic(file, bytes) {
  const part = `${file}.${process.pid}-${threadId}.part`;
  await writeFile(part, bytes);
  await rename(part, file);
}
