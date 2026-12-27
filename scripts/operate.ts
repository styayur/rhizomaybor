import { stdin, stdout, argv } from 'node:process';
import { operate } from '../lib/project/operations';

async function readRequest() {
  if (argv.length === 3 && argv[2] === 'describe') return { version: 1, action: 'describe' };
  if (argv.length !== 2 || stdin.isTTY) throw Error('Pass describe or pipe one UTF-8 JSON request on stdin.');
  const buffers: Buffer[] = [];
  let bytes = 0;
  for await (const chunk of stdin) {
    bytes += chunk.length;
    if (bytes > 32 * 1024 * 1024) throw Error('Request exceeds 32 MiB.');
    buffers.push(chunk);
  }
  try {
    return JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(Buffer.concat(buffers)));
  } catch {
    throw Error('Expected one UTF-8 JSON request.');
  }
}

async function main() {
  try {
    const result = operate(await readRequest());
    stdout.write(JSON.stringify(result) + '\n');
    if (!result.ok) process.exitCode = 1;
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Invalid request.';
    stdout.write(JSON.stringify({ ok: false, version: 1, error: { code: 'REQUEST', path: 'stdin', message } }) + '\n');
    process.exitCode = 1;
  }
}
void main();
