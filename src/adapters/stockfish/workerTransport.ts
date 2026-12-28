import type { UciTransport } from './uciEngine';

/** Stockfish in a Web Worker. The script loads the .wasm file that sits beside it. */
export function workerTransport(url: string): UciTransport {
  const worker = new Worker(url);
  return {
    send: (line) => worker.postMessage(line),
    onLine: (listener) => {
      worker.onmessage = (event: MessageEvent<unknown>) => {
        for (const line of String(event.data).split('\n')) if (line.trim()) listener(line.trim());
      };
    },
    onError: (listener) => {
      worker.onerror = (event) => listener(new Error(event.message || 'The engine could not start'));
    },
    close: () => worker.terminate(),
  };
}
