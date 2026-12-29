import { measureSpeed } from '../application/measureSpeed';
import type { Screen } from './context';
import { bar, el } from './dom';

export const showSpeed: Screen = ({ app, t, lang, deepSearch, exporter, back }) => {
  let left = false;
  const start = el('button', { type: 'button', className: 'primary' }, t('speed.start'));
  const progress = el('progress', { hidden: true });
  const status = el('p', { className: 'status' });
  status.setAttribute('role', 'status');
  const results = el('dl', { className: 'results', hidden: true });

  let report = '';
  const copy = el('button', { type: 'button', hidden: true }, t('speed.copy'));
  copy.onclick = async () => {
    try {
      await exporter.copy(report);
      status.textContent = t('export.copied');
    } catch (error) {
      console.error('copy failed', error);
      status.textContent = t('export.failed');
    }
  };

  app.replaceChildren(
    bar(t('speed.title'), t('common.back'), back),
    el('p', { className: 'help' }, t('speed.about')),
    progress, results, status, el('div', { className: 'column' }, copy, start));

  const number = (value: number): string => new Intl.NumberFormat(lang, { maximumFractionDigits: 1 }).format(value);
  const duration = (seconds: number): string =>
    seconds < 90 ? t('unit.seconds', number(seconds)) : t('unit.minutes', number(seconds / 60));

  start.onclick = async () => {
    start.hidden = true;
    results.hidden = copy.hidden = true;
    progress.hidden = false;
    try {
      const engineName = await deepSearch.name();
      const result = await measureSpeed({
        analyse: (position) => (left ? Promise.reject(new Error('left')) : deepSearch.analyse(position)),
      }, () => performance.now(), (done, total) => {
        progress.max = total;
        progress.value = done;
        status.textContent = done < total ? t('speed.progress', String(done + 1), String(total)) : '';
      });
      if (left) return;
      const rows: [string, string, boolean][] = [
        [t('speed.perPosition'), duration(result.secondsPerPosition), true],
        [t('speed.perGame'), duration(result.secondsPerGame), true],
        [t('speed.budget'), new Intl.NumberFormat(lang).format(deepSearch.nodes), false],
        [t('speed.engine'), engineName, false],
        [t('speed.phone'), phone(navigator.userAgent), false],
        [t('speed.version'), __APP_VERSION__, false],
      ];
      results.replaceChildren(...rows.map(([name, value, main]) =>
        el('div', { className: main ? 'main' : '' }, el('dt', {}, name), el('dd', {}, value))));
      report = [`Kopi Chess · ${t('speed.title')}`, ...rows.map(([name, value]) => `${name}: ${value}`)].join('\n');
      copy.hidden = false;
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

/** The model and Android version, which the WebView gives as `Linux; Android 14; Pixel 6 Build/…`. */
function phone(userAgent: string): string {
  const [, version, model] = /Android ([\d.]+)(?:; ([^;)]+?))?(?: Build\/[^;)]*)?[;)]/.exec(userAgent) ?? [];
  return version ? [model, `Android ${version}`].filter(Boolean).join(', ') : navigator.platform || '–';
}
