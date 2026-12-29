import { winPercent, type Evaluation } from '../domain/analysis/evaluation';
import type { MoveReview } from '../domain/analysis/review';

const WIDTH = 600;
const HEIGHT = 120;
const MARKED = ['MISTAKE', 'BLUNDER', 'MISSED_MATE'];

export interface EvalGraph {
  readonly element: HTMLElement;
  /** Marks the position being shown. */
  show(ply: number): void;
}

/** White's Win % position by position, 100 % at the top. Touching it goes to the nearest move. */
export function evalGraph(
  evaluations: readonly Evaluation[], reviews: readonly MoveReview[], label: string, onPick: (ply: number) => void,
): EvalGraph {
  const steps = Math.max(1, evaluations.length - 1);
  const x = (ply: number): string => (WIDTH * ply / steps).toFixed(1);
  const y = (ply: number): string => (HEIGHT * (1 - winPercent(evaluations[ply]!, 'w') / 100)).toFixed(1);
  const points = evaluations.map((_, ply) => `${x(ply)},${y(ply)}`);
  const markers = reviews.flatMap(({ category }, index) => (MARKED.includes(category)
    ? [`<i class="marker cat-${category}" style="left:${100 * (index + 1) / steps}%;top:${100 - winPercent(evaluations[index + 1]!, 'w')}%"></i>`]
    : []));

  const element = document.createElement('div');
  element.className = 'graph';
  element.setAttribute('role', 'img');
  element.setAttribute('aria-label', label);
  // Only numbers and category codes go in here, never text from outside.
  element.innerHTML = `<svg viewBox="0 0 ${WIDTH} ${HEIGHT}" preserveAspectRatio="none" aria-hidden="true">
    <path class="white" d="M0,${HEIGHT} L${points.join(' L')} L${WIDTH},${HEIGHT} Z"/>
    <line class="middle" x1="0" x2="${WIDTH}" y1="${HEIGHT / 2}" y2="${HEIGHT / 2}"/>
    <polyline points="${points.join(' ')}"/></svg>${markers.join('')}<i class="cursor"></i>`;
  element.onclick = (event) => {
    const { left, width } = element.getBoundingClientRect();
    onPick(Math.round((event.clientX - left) / width * steps));
  };
  const cursor = element.querySelector<HTMLElement>('.cursor')!;
  return {
    element,
    show: (ply) => {
      cursor.style.left = `${100 * ply / steps}%`;
    },
  };
}
