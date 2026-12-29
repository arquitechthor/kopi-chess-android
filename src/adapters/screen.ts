import { registerPlugin } from '@capacitor/core';

/** ScreenPlugin.java, the native half. */
const plugin = registerPlugin<{ keepOn(call: { on: boolean }): Promise<void> }>('Screen');

export function keepScreenOn(on: boolean): void {
  plugin.keepOn({ on }).catch((error: unknown) => console.warn('the screen may go off', error));
}
