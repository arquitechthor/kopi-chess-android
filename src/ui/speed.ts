import { measureSpeed } from '../application/measureSpeed';
import type { Screen } from './context';
import { bar, el } from './dom';

export const showSpeed: Screen = ({ app, t, lang, deepSearch, back }) => {
  let left = false;
  const start = el('button', { type: 'button', className: 'primary' }, t('speed.start'));
  const progress = el('progress', { hidden: true });
  const status = el('p', { className: 'status' });
  status.setAttribute('role', 'status');
  const results = el('dl', { className: 'results', hidden: true });

  app.replaceChildren(
    bar(t('speed.title'), t('common.back'), back),
    el('p', { className: 'help' }, t('speed.about')),
    progress, status, results, start);

  const number = (value: number): string => new Intl.NumberFormat(lang, { maximumFractionDigits: 1 }).format(value);
  const duration = (seconds: number): string =>
    seconds < 90 ? t('unit.seconds', number(seconds)) : t('unit.minutes', number(seconds / 60));

  start.onclick = async () => {
    start.hidden = true;
    results.hidden = true;
    progress.hidden = false;
    try {
      const result = await measureSpeed({
        analyse: (position) => (left ? Promise.reject(new Error('left')) : deepSearch.analyse(position)),
      }, () => performance.now(), (done, total) => {
        progress.max = total;
        progress.value = done;
        status.textContent = done < total ? t('speed.progress', String(done + 1), String(total)) : '';
      });
      if (left) return;
      results.replaceChildren(
        el('div', {}, el('dt', {}, t('speed.perPosition')), el('dd', {}, duration(result.secondsPerPosition))),
        el('div', {}, el('dt', {}, t('speed.perGame')), el('dd', {}, duration(result.secondsPerGame))));
      results.hidden = false;
      deepSearch.close();
    } catch (error) {
      if (left) return;
      console.error('speed test failed', error);
      status.textContent = t('speed.failed');
    }
    progress.hidden = true;
    start.textContent = t('speed.again');
    start.hidden = false;
  };

  return () => {
    left = true;
    deepSearch.close();
  };
};
