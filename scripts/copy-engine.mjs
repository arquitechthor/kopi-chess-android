// Puts Stockfish where the app loads it from: public/engine/. The script
// finds its .wasm by its own name, so both files share one.
import { copyFileSync, mkdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const target = join(root, 'public', 'engine');
mkdirSync(target, { recursive: true });
for (const extension of ['js', 'wasm']) {
  copyFileSync(
    join(root, 'node_modules', 'stockfish', 'bin', `stockfish-19-lite-single.${extension}`),
    join(target, `stockfish.${extension}`));
}
