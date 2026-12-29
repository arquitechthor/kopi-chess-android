import type { ImportFailure, ImportReport } from '../application/importGames';
import type { PgnGame } from '../domain/chess/pgn';
import type { Screen } from './context';
import { bar, el } from './dom';

/** Far more than anyone's own games; a whole database would block a phone. */
const MAX_BYTES = 5_000_000;
const MAX_FAILURES_SHOWN = 5;

/** Games from a PGN file, or from pasted text. */
export const showImport: Screen = ({ app, t, importGames, back, replace }) => {
  let left = false;
  let games: readonly PgnGame[] = [];

  const file = el('input', { type: 'file', hidden: true });
  const choose = el('button', { type: 'button', onclick: () => file.click() }, t('import.choose'));
  const text = el('textarea', { rows: 7, spellcheck: false, placeholder: '1. e4 e5 2. Nf3…' });
  text.setAttribute('autocapitalize', 'off');
  const found = el('p', { hidden: true });
  const mine = el('input', { type: 'checkbox', checked: true });
  const mineLabel = el('label', { className: 'check', hidden: true }, mine, el('span', {}, t('import.mine')));
  const go = el('button', { type: 'button', className: 'primary', disabled: true }, t('import.go'));
  const progress = el('progress', { hidden: true });
  const report = el('section', { className: 'report', hidden: true });
  report.setAttribute('role', 'status');

  const form = el('div', { className: 'import' },
    el('p', { className: 'help' }, t('import.about')),
    file, choose,
    el('label', { className: 'field' }, t('import.paste'), text),
    found, mineLabel, progress, go);
  app.replaceChildren(bar(t('import.title'), t('common.back'), back), form, report);

  function read(pgn: string): void {
    const result = importGames.read(pgn);
    games = result.games;
    found.hidden = !pgn.trim();
    found.textContent = games.length === 0 ? t('import.none') : t('import.found', String(games.length));
    mineLabel.hidden = result.own === 0;
    go.disabled = games.length === 0;
  }

  let typing: ReturnType<typeof setTimeout> | undefined;
  text.oninput = () => {
    clearTimeout(typing);
    typing = setTimeout(() => read(text.value), 300);
  };

  file.onchange = async () => {
    const chosen = file.files?.[0];
    file.value = ''; // so choosing the same file again counts as a change
    if (!chosen) return;
    clearTimeout(typing);
    text.value = '';
    if (chosen.size > MAX_BYTES) {
      games = [];
      found.hidden = false;
      found.textContent = t('import.tooBig');
      mineLabel.hidden = true;
      go.disabled = true;
      return;
    }
    try {
      read(decode(await chosen.arrayBuffer()));
    } catch (error) {
      console.error('file not read', error);
      found.hidden = false;
      found.textContent = t('import.unreadable');
    }
  };

  go.onclick = async () => {
    clearTimeout(typing);
    if (text.value) read(text.value);
    if (games.length === 0) return;
    go.disabled = choose.disabled = text.disabled = mine.disabled = true;
    progress.hidden = false;
    progress.max = games.length;
    const result = await importGames.run(games, mine.checked, (done) => {
      progress.value = done;
    });
    if (left) return;
    form.hidden = true;
    report.hidden = false;
    report.replaceChildren(...summary(result));
  };

  function summary({ added, known, reviewed, failures }: ImportReport): HTMLElement[] {
    const line = (key: 'import.added' | 'import.known' | 'import.reviewed' | 'import.failures', count: number): HTMLElement[] =>
      (count > 0 ? [el('p', {}, t(key, String(count)))] : []);
    const only = [...added, ...reviewed, ...known];
    return [
      ...line('import.added', added.length),
      ...line('import.reviewed', reviewed.length),
      ...line('import.known', known.length),
      ...line('import.failures', failures.length),
      el('ul', { className: 'failures' }, ...failures.slice(0, MAX_FAILURES_SHOWN).map((failure) => el('li', {}, why(failure)))),
      only.length === 1
        ? el('button', { type: 'button', className: 'primary', onclick: () => replace({ name: 'replay', id: only[0]! }) }, t('import.open'))
        : el('button', { type: 'button', className: 'primary', onclick: back }, t('import.toHistory')),
    ];
  }

  const why = ({ number, problem, move }: ImportFailure): string =>
    `${t('import.game', String(number))}: ${t(`import.problem.${problem}`, move)}`;

  return () => {
    left = true;
    clearTimeout(typing);
  };
};

/** UTF-8, or the Western European encoding of old PGN files. */
function decode(bytes: ArrayBuffer): string {
  try {
    return new TextDecoder('utf-8', { fatal: true }).decode(bytes);
  } catch {
    return new TextDecoder('windows-1252').decode(bytes);
  }
}
