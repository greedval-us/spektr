import type { Settings } from '../api/types.ts';
import type { PageId } from '../resources/navigation.ts';

type NavigationIcons = Record<PageId, string>;

export const navigationIcons = {
  standard: {
    workspace: 'M12 8a3 3 0 1 1-6 0 3 3 0 1 1 6 0M3 20v-2a6 6 0 0 1 12 0v2M16 5a3 3 0 0 1 0 6m2 3a5 5 0 0 1 3 4.6V20',
    monitoring: 'M2 12h5l3-8 4 16 3-8h5',
    groups: 'M8 4h11a2 2 0 0 1 2 2v7a2 2 0 0 1-2 2h-3l-4 3v-3H8a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2ZM3 9v7a3 3 0 0 0 3 3h1v2l3-2m0-11h7m-7 3h5',
    rules: 'M5 4h13a2 2 0 0 1 2 2v14H6a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2Zm-1 13a2 2 0 0 1 2-2h14M8 8h8m-8 3h5',
    matches: 'M16.5 10a6.5 6.5 0 1 1-13 0 6.5 6.5 0 1 1 13 0M15 15l5.5 5.5M7 10l2 2 4-4',
    settings: 'M10 3h4l1 2 3 2 2-.3 2 3-2 2v1l2 2-2 3-2-.3-3 2-1 2h-4l-1-2-3-2-2 .3-2-3 2-2v-1l-2-2 2-3 2 .3 3-2zM15 12a3 3 0 1 1-6 0 3 3 0 1 1 6 0',
  },
  imperium: {
    workspace: 'M6 18V9l6-6 6 6v9l-6 4zM2 8l4 3m16-3-4 3M6 11l6 3 6-3m-6 3v8M9 3h6',
    monitoring: 'M3 17V8l4 3V6l5-4 5 4v5l4-3v9l-9 5zM2 14h7l3-6 2 9 2-3h6',
    groups: 'M3 4h18M5 4v13l7 5 7-5V4M9 4v10l3 3 3-3V4M7 9h10',
    rules: 'M12 6 7 3H2v15h5l5 3 5-3h5V3h-5l-5 3v15M5 8l4 1m-4 3 4 1m6-4 4-1m-4 5 4-1',
    matches: 'M12 2 6 8l2 10 4 4 4-4 2-10zM6 8 2 6l2 6 3 1m11-5 4-2-2 6-3 1M9 12l3 2 3-2m-3 2v4',
    settings: 'M9 3h6l1 3 4 1 2 5-3 3v4l-5 2-2-2-2 2-5-2v-4l-3-3 2-5 4-1zM12 7l4 5-4 4-4-4z',
  },
  witcher: {
    workspace: 'M3 20l2-5 5-2-3-4 1-5 4-2 4 2 1 5-3 4 5 2 2 5M7 19l5 3 5-3M9 8l3 2 3-2',
    monitoring: 'M2 12Q12-1 22 12 12 25 2 12ZM12 7l2 5-2 5-2-5zM6 5 4 3m14 2 2-2',
    groups: 'M12 2 4 7l2 10 6 5 6-5 2-10zM4 7l8 5 8-5m-8 5v10M2 14l4 3m16-3-4 3',
    rules: 'M6 3h15l-3 4v12l-2 2H3l2-4V6a3 3 0 0 1 6 0H6m-1 11h9l2 4M8 10h7m-7 3h5',
    matches: 'M12 2 3 17h18zM12 9l-3 5h6zM12 17v5M3 6l4 3m14-3-4 3',
    settings: 'M12 2l3 5 6-1-2 6 2 6-6-1-3 5-3-5-6 1 2-6-2-6 6 1zM12 9l3 3-3 3-3-3z',
  },
  cyberpunk: {
    workspace: 'M3 8V3h5m8 0h5v5M3 16v5h5m8 0h5v-5M9 6h6v5H9zM7 18v-2l2-2h8v4',
    monitoring: 'M2 4h13l5 5v3M2 19h18l2-2M2 12h5l3-5 4 9 2-4h6',
    groups: 'M2 7l4-4h16v9l-4 4h-7l-6 5v-5H2zM6 8h12M6 11h7',
    rules: 'M4 7l4-4h12v14l-4 4H4zM8 8h8m-8 4h5m-5 4h3m4 0h1',
    matches: 'M2 9V5l3-3h4m6 0h7v7M2 15v7h7m6 0h4l3-3v-4M6 12h3l2 3 6-7',
    settings: 'M5 9l4-4h10v10l-4 4H5zM9 9h6v6H9zM10 2v3m5-3v3m-6 14v3m5-3v3M2 10h3m-3 5h3m14-6h3m-3 5h3',
  },
} satisfies Record<Settings['visualStyle'], NavigationIcons>;
