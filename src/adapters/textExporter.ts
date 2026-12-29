import { registerPlugin } from '@capacitor/core';
import type { TextExporter } from '../application/ports';

/** ExportPlugin.java, the native half. */
export function androidExporter(): TextExporter {
  const plugin = registerPlugin<{
    save(call: { name: string; text: string }): Promise<{ saved: boolean }>;
    share(call: { name: string; text: string }): Promise<void>;
    copy(call: { text: string }): Promise<void>;
  }>('Export');
  return {
    save: async (name, text) => (await plugin.save({ name, text })).saved,
    share: (name, text) => plugin.share({ name, text }),
    copy: (text) => plugin.copy({ text }),
  };
}

/** For `npm run dev`: a download, and the browser's clipboard. */
export function browserExporter(): TextExporter {
  const download = (name: string, text: string): void => {
    const link = document.createElement('a');
    link.href = URL.createObjectURL(new Blob([text], { type: 'application/x-chess-pgn' }));
    link.download = name;
    link.click();
    URL.revokeObjectURL(link.href);
  };
  return {
    save: async (name, text) => {
      download(name, text);
      return true;
    },
    share: async (name, text) => download(name, text),
    copy: (text) => navigator.clipboard.writeText(text),
  };
}
