import { readFileSync } from 'node:fs';
import { Worker } from 'node:worker_threads';
import { PageTransport } from '../src/engine/page-transport';

/** Runs the Stockfish that ships inside engine.html, taken from the page itself, under Node. */
export async function startShippedEngine() {
  const html = readFileSync(new URL('../assets/engine/engine.html', import.meta.url), 'utf8');
  const source = /<script id="engine" type="text\/plain">([\s\S]*?)<\/script>/.exec(html)![1]!;
  // Give the script a browser-style worker scope so it takes the same path as on a phone.
  const shim = `
    const { parentPort } = require('node:worker_threads');
    const vm = require('node:vm');
    const scope = {
      location: { hash: '', origin: 'null', pathname: '/engine.js', href: 'blob:null/engine.js' },
      onmessage: null, postMessage: (m) => parentPort.postMessage(m), console, atob, Response, URL,
      WebAssembly, ReadableStream, Headers, performance, setTimeout, clearTimeout, setInterval, clearInterval, TextDecoder,
      TextEncoder, crypto, Promise, WorkerGlobalScope: function () {}, close() {},
    };
    scope.self = scope; scope.globalThis = scope;
    parentPort.on('message', (data) => scope.onmessage({ data }));
    vm.runInNewContext(${JSON.stringify(source)}, scope);
  `;
  const worker = new Worker(shim, { eval: true });
  const transport = new PageTransport();
  worker.on('message', (line) => transport.receive(String(line)));
  const failed = new Promise<never>((_, reject) => worker.on('error', reject));
  failed.catch(() => undefined);
  transport.connect((line) => worker.postMessage(line));
  return { transport, failed, stop: () => worker.terminate() };
}
