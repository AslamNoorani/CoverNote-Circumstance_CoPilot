import { describe, expect, it } from 'vitest';
import { createWindowOptions } from '../../app/main/window-options';

describe('BrowserWindow security options', () => {
  it('uses a sandboxed renderer with an isolated, restricted preload', () => {
    const options = createWindowOptions('C:/app/out/preload/index.js');

    expect(options.webPreferences).toMatchObject({
      preload: 'C:/app/out/preload/index.js',
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      webSecurity: true,
    });
  });
});