import { app } from 'electron';
import { join } from 'node:path';

// Windows loads the individual ICO frames from a real file outside app.asar.
export const appIcon = app.isPackaged
  ? join(process.resourcesPath, 'spektr.ico')
  : join(import.meta.dirname, 'assets', 'spektr.ico');
