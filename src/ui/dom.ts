import type { BotProfile } from '../domain/game/game';

/** Builds an element; text goes in as text, never as HTML. */
export function el<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  props: Partial<HTMLElementTagNameMap[K]> = {},
  ...children: (Node | string)[]
): HTMLElementTagNameMap[K] {
  const node = Object.assign(document.createElement(tag), props);
  node.append(...children);
  return node;
}

export function bar(title: string, backLabel: string, back: () => void): HTMLElement {
  const button = el('button', { type: 'button', className: 'back', onclick: back }, '‹');
  button.setAttribute('aria-label', backLabel);
  return el('header', { className: 'bar' }, button, el('h1', {}, title));
}

const BOT_GLYPHS: Readonly<Record<BotProfile, string>> = { PAWN: '♟', KNIGHT: '♞', BISHOP: '♝', ROOK: '♜', QUEEN: '♛' };
/** Asks for the plain glyph, never the emoji. */
export const TEXT_STYLE = '\uFE0E';

/** The bot's piece; a king for an imported game. */
export function botGlyph(bot: BotProfile | null): HTMLElement {
  return el('span', { className: 'glyph', ariaHidden: 'true' }, (bot ? BOT_GLYPHS[bot] : '♚') + TEXT_STYLE);
}

/** A modal question: the value of the button pressed, or null if it was dismissed. */
export function ask(dialog: HTMLDialogElement, question: string, className: string, buttons: HTMLButtonElement[]): Promise<string | null> {
  return new Promise((resolve) => {
    dialog.className = className;
    dialog.returnValue = '';
    for (const button of buttons) button.onclick = () => dialog.close(button.value);
    dialog.replaceChildren(el('p', {}, question), el('div', { className: 'answers' }, ...buttons));
    dialog.onclose = () => resolve(dialog.returnValue || null);
    dialog.showModal();
  });
}
