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
