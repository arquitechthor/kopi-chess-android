// Portable Game Notation, the text chess programs exchange games in. This
// file knows the notation only; which moves are legal is for whoever plays them.

export type PgnResult = '1-0' | '0-1' | '1/2-1/2' | '*';

export interface PgnMove {
  readonly san: string;
  /** The `{…}` comments after the move. */
  readonly comment: string;
}

export interface PgnGame {
  readonly tags: ReadonlyMap<string, string>;
  /** The comments before the first move. */
  readonly comment: string;
  readonly moves: readonly PgnMove[];
  readonly result: PgnResult;
}

const TOKEN = /\s+|\[\s*([A-Za-z0-9_]+)\s*"((?:\\.|[^"\\])*)"\s*\]|\{([^}]*)\}?|;[^\n]*|(\()|(\))|\$\d+|(1-0|0-1|1\/2-1\/2|\*)(?=[\s;{(]|$)|(?:\d+\s*\.+|\d+(?=\s))|([^\s{}();$]+)/gy;

/**
 * The games in `text`. The main line, its comments and the tags are kept;
 * variations, `;` comments and annotations are skipped.
 */
export function parsePgn(text: string): PgnGame[] {
  const source = text.replace(/^\uFEFF/, '').replace(/\r\n?/g, '\n').replace(/^%.*$/gm, '');
  const games: PgnGame[] = [];
  let tags = new Map<string, string>();
  let moves: { san: string; comment: string }[] = [];
  let comment = '';
  let depth = 0;

  const close = (result?: PgnResult): void => {
    if (tags.size > 0 || moves.length > 0) {
      const tag = tags.get('Result');
      games.push({ tags, comment, moves, result: result ?? (isResult(tag) ? tag : '*') });
    }
    tags = new Map();
    moves = [];
    comment = '';
    depth = 0;
  };

  TOKEN.lastIndex = 0;
  while (TOKEN.lastIndex < source.length) {
    const at = TOKEN.lastIndex;
    const token = TOKEN.exec(source);
    if (!token) {
      TOKEN.lastIndex = at + 1; // a stray character
      continue;
    }
    const [, name, value, words, open, shut, result, word] = token;
    if (name !== undefined) {
      if (moves.length > 0) close(); // the next game starts, and this one had no result at its end
      tags.set(name, value!.replace(/\\(.)/g, '$1'));
    } else if (open) {
      depth++;
    } else if (shut) {
      depth = Math.max(0, depth - 1);
    } else if (depth > 0) {
      continue;
    } else if (words !== undefined) {
      const last = moves[moves.length - 1];
      const clean = words.replace(/\s+/g, ' ').trim();
      if (last) last.comment = `${last.comment} ${clean}`.trim();
      else comment = `${comment} ${clean}`.trim();
    } else if (result) {
      close(result as PgnResult);
    } else if (word && !/^[!?.]+$/.test(word)) {
      moves.push({ san: word, comment: '' });
    }
  }
  close();
  return games;
}

const isResult = (text: string | undefined): text is PgnResult =>
  text === '1-0' || text === '0-1' || text === '1/2-1/2' || text === '*';

const LINE_WIDTH = 80;

export function formatPgn({ tags, comment, moves, result }: PgnGame): string {
  const header = [...tags].map(([name, value]) => `[${name} "${value.replace(/[\r\n]+/g, ' ').replace(/["\\]/g, '\\$&')}"]\n`).join('');
  const words = comment ? [braced(comment)] : [];
  moves.forEach((move, index) => {
    const number = Math.floor(index / 2) + 1;
    const before = index === 0 ? comment : moves[index - 1]!.comment;
    if (index % 2 === 0) words.push(`${number}.`);
    else if (before) words.push(`${number}...`);
    words.push(move.san);
    if (move.comment) words.push(braced(move.comment));
  });
  words.push(result);

  // A command such as `[%eval 0.34]` stays on one line: not every program reads it broken in two.
  const lines: string[] = [];
  let line = '';
  for (const word of words.flatMap((text) => text.match(/\[%[^\]]*\]|\S+/g) ?? [])) {
    if (line && line.length + 1 + word.length > LINE_WIDTH) {
      lines.push(line);
      line = word;
    } else {
      line = line ? `${line} ${word}` : word;
    }
  }
  return `${header}\n${[...lines, line].join('\n')}\n`;
}

const braced = (comment: string): string => `{ ${comment.replace(/[{}]/g, '')} }`;
