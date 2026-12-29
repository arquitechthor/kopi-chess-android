/** Where UCI lines go to and come from: a Web Worker in the app, a process in the tests. */
export interface UciTransport {
  send(line: string): void;
  onLine(listener: (line: string) => void): void;
  onError(listener: (error: Error) => void): void;
  close(): void;
}

export interface SearchRequest {
  readonly fen: string;
  readonly options: Readonly<Record<string, string | number | boolean>>;
  /** What follows `go`: `movetime 300`, `nodes 1000000`. */
  readonly go: string;
  readonly timeoutMs: number;
  /** Forget everything searched before, so the result depends on this position alone. */
  readonly clean?: boolean;
}

/** The engine's last full word on one of the lines it was asked for, for the side to move. */
export interface UciLine {
  readonly score: 'cp' | 'mate';
  readonly value: number;
  readonly pv: readonly string[];
}

export interface SearchResult {
  readonly bestMove: string;
  readonly lines: readonly UciLine[];
}

const INFO = /^info .*?\bmultipv (\d+) score (cp|mate) (-?\d+) (?!lowerbound|upperbound).*? pv (.+)$/;

const START_TIMEOUT_MS = 30_000;

/**
 * One Stockfish, one search at a time: requests queue up. An engine that
 * dies or stops answering is closed, and the next request starts a new one.
 */
export class UciEngine {
  private transport: UciTransport | null = null;
  private engineName = '';
  private queue: Promise<unknown> = Promise.resolve();
  private listener: ((line: string) => void) | null = null;
  private failure: ((error: Error) => void) | null = null;

  constructor(private readonly open: () => UciTransport) {}

  /** Starts the engine if it is not running; its name. */
  start(): Promise<string> {
    return this.enqueue(async () => {
      await this.ensureStarted();
      return this.engineName;
    });
  }

  search(request: SearchRequest): Promise<SearchResult> {
    return this.enqueue(async () => {
      const transport = await this.ensureStarted();
      if (request.clean) transport.send('ucinewgame');
      for (const [name, value] of Object.entries(request.options)) {
        transport.send(`setoption name ${name} value ${value}`);
      }
      await this.exchange(['isready'], (line) => line === 'readyok', START_TIMEOUT_MS);
      const lines: UciLine[] = [];
      const answer = await this.exchange(
        [`position fen ${request.fen}`, `go ${request.go}`], (line) => {
          const info = INFO.exec(line);
          if (info) lines[Number(info[1]) - 1] = { score: info[2] as 'cp' | 'mate', value: Number(info[3]), pv: info[4]!.split(' ') };
          return line.startsWith('bestmove');
        }, request.timeoutMs);
      const move = answer.split(/\s+/)[1];
      if (!move || move === '(none)') throw new Error(`No move in ${request.fen}`);
      return { bestMove: move, lines };
    });
  }

  /** Ends the running search early; its promise still resolves, with the best move so far. */
  stop(): void {
    this.transport?.send('stop');
  }

  /** Ends the engine and frees its memory; a running search fails. The next request starts a new one. */
  close(): void {
    const failure = this.failure;
    this.discard();
    failure?.(new Error('The engine was closed'));
  }

  private enqueue<T>(task: () => Promise<T>): Promise<T> {
    const result = this.queue.then(task);
    this.queue = result.catch(() => undefined);
    return result;
  }

  private async ensureStarted(): Promise<UciTransport> {
    if (this.transport) return this.transport;
    const transport = this.open();
    this.transport = transport;
    transport.onLine((line) => {
      if (this.transport !== transport) return;
      if (line.startsWith('id name ')) this.engineName = line.slice(8);
      this.listener?.(line);
    });
    transport.onError((error) => {
      if (this.transport !== transport) return;
      this.discard();
      this.failure?.(error);
    });
    await this.exchange(['uci'], (line) => line === 'uciok', START_TIMEOUT_MS);
    return transport;
  }

  /** Sends `lines` and waits for the line that `isAnswer` accepts. */
  private exchange(lines: readonly string[], isAnswer: (line: string) => boolean, timeoutMs: number): Promise<string> {
    return new Promise((resolve, reject) => {
      const done = (): void => {
        clearTimeout(timer);
        this.listener = null;
        this.failure = null;
      };
      const fail = (error: Error): void => {
        done();
        reject(error);
      };
      const timer = setTimeout(() => {
        this.discard();
        fail(new Error(`The engine did not answer "${lines[lines.length - 1]}" in ${timeoutMs} ms`));
      }, timeoutMs);
      this.failure = fail;
      this.listener = (line) => {
        if (!isAnswer(line)) return;
        done();
        resolve(line);
      };
      for (const line of lines) this.transport!.send(line);
    });
  }

  private discard(): void {
    this.transport?.close();
    this.transport = null;
  }
}
