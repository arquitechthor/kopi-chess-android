import type { Context } from './context';
import { ask, el } from './dom';

/**
 * Asks what to do with some PGN and does it.
 *
 * @returns what to tell the person, or an empty text if they changed their mind
 */
export async function exportPgn(
  { t, exporter }: Pick<Context, 't' | 'exporter'>, dialog: HTMLDialogElement, question: string, name: string, pgn: string,
): Promise<string> {
  const button = (value: string, label: string, className = ''): HTMLButtonElement =>
    el('button', { type: 'button', value, className }, label);
  const answer = await ask(dialog, question, 'stacked', [
    button('share', t('export.share'), 'primary'),
    button('save', t('export.save')),
    button('copy', t('export.copy')),
    button('', t('common.cancel'), 'quiet'),
  ]);
  try {
    switch (answer) {
      case 'share':
        await exporter.share(name, pgn);
        return '';
      case 'save':
        return (await exporter.save(name, pgn)) ? t('export.saved') : '';
      case 'copy':
        await exporter.copy(pgn);
        return t('export.copied');
      default:
        return '';
    }
  } catch (error) {
    console.error('export failed', error);
    return t('export.failed');
  }
}
