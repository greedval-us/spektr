import type { Settings } from '../api/types.ts';

const paths = {
  read: 'M5 12l4 4L19 6',
  readAll: 'M2 12l5 5L17 6M11 15l2 2L23 6',
  unread: 'M13 5H4a2 2 0 0 0-2 2v10a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2v-6M3 7l9 6 5-3.3M22 5a3 3 0 1 1-6 0 3 3 0 1 1 6 0',
  chat: 'M7 18H5a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2h-7l-5 4v-4ZM7 9h10M7 13h6',
  add: 'M12 5v14M5 12h14',
  importFile: 'M13 3H5a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V9l-6-6h-2Zm1 0v7h7M11 8v9m-4-4 4 4 4-4',
  edit: 'M4 16 16 4a2.8 2.8 0 0 1 4 4L8 20l-5 1 1-5ZM14 6l4 4',
  close: 'M6 6l12 12M18 6 6 18',
  reset: 'M3 5v6h6M3 11a9 9 0 1 1 2 7M10 10l5 5m0-5-5 5',
  refresh: 'M20 10a8 8 0 1 0-1 6M20 4v6h-6',
  chart: 'M3 3v17h18M8 15v-4m5 4V6m5 9V9',
  pulse: 'M2 12h5l3-8 4 16 3-8h5',
  journal: 'M6 3h12a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2ZM8 8h8m-8 4h8m-8 4h4',
  clean: 'm14 10 6-7M9 11l5-1 3 4-4 6H3l6-9Zm0 0 6 6m2 3h4',
  remove: 'M3 6h18M9 6V3h6v3M5 6l1 15h12l1-15M10 10v7m4-7v7',
  bell: 'M5 10a7 7 0 1 1 14 0c0 5 2 5 2 7H3c0-2 2-2 2-7Zm5 10q2 2 4 0',
  backup: 'M4 6c0-5 16-5 16 0s-16 5-16 0v12c0 5 16 5 16 0V6M4 12c0 5 16 5 16 0',
  expand: 'M9 5H5v4M15 5h4v4M5 15v4h4m10-4v4h-4',
  adjust: 'M3 7h3m4 0h11M3 17h11m4 0h3M6 7a2 2 0 1 0 4 0 2 2 0 1 0-4 0m8 10a2 2 0 1 0 4 0 2 2 0 1 0-4 0',
  search: 'M17 10.5a6.5 6.5 0 1 1-13 0 6.5 6.5 0 1 1 13 0ZM15.5 15.5 21 21',
};

export type ActionName = keyof typeof paths;

const variants: Record<Settings['visualStyle'], Partial<typeof paths>> = {
  standard: {},
  imperium: {
    add: 'M12 3v18M3 12h18M10 4h4m-4 16h4M4 10v4m16-4v4',
    search: 'M10 2 3 6v7l7 5 7-5V6zM15 15l6 6m-4-1 3-3M7 9h6m-3-3v6',
    adjust: 'M3 4h18l-7 9v6l-4 2v-8zM6 8h12',
    chat: 'M3 4h18v12H11l-5 5v-5H3zM7 8h10M7 12h6',
    read: 'M3 11l7 7L21 4M5 16l5 5 5-6',
    bell: 'M3 18l3-5V8l6-6 6 6v5l3 5zM6 14h12m-8 7h4',
  },
  witcher: {
    add: 'M12 2v20M2 12h20M12 7l5 5-5 5-5-5z',
    search: 'M10 3a7 7 0 1 1 0 14 7 7 0 0 1 0-14zm5 12 6 6M6 10l4-3 4 3-4 3z',
    adjust: 'M3 4h18L12 19zM7 10h10m-5 9v3',
    chat: 'M2 11Q4 3 12 3t10 8q-2 7-10 7l-6 3 1-4Q3 16 2 11zM7 10h10m-8 4h5',
    read: 'M4 10l6 9L21 4 10 15z',
    bell: 'M12 2Q5 6 6 12l-3 6h18l-3-6q1-6-6-10zm-3 18 3 2 3-2',
  },
  cyberpunk: {
    add: 'M10 3h4v7h7v4h-7v7h-4v-7H3v-4h7z',
    search: 'M3 7l4-4h10v10l-4 4H3zM15 15l6 6M7 7h5',
    adjust: 'M3 7h4m5 0h9M7 5h5v4H7zM3 17h10m5 0h3m-8-2h5v4h-5z',
    chat: 'M2 7l4-4h16v10l-4 4h-7l-5 4v-4H2zM6 8h11M6 12h6',
    read: 'M2 12h4l4 5L21 5M12 19l5-5',
    bell: 'M4 18v-3l2-2V7l4-4h7v10l3 2v3zm6 3h5',
  },
};

export function actionIcon(name: ActionName, style: Settings['visualStyle']) {
  return variants[style][name] ?? paths[name];
}
