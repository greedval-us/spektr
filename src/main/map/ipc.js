import { checkMainSender } from '../ipc.js';
import { isMapTileKey, MapRegionError } from '../../shared/mapArea.js';
import { MapProviderError } from './provider.js';

const credits = new Map([
  ['openfreemap', 'https://openfreemap.org/'],
  ['openmaptiles', 'https://openmaptiles.org/'],
  ['osm', 'https://www.openstreetmap.org/copyright'],
  ['terrain', 'https://github.com/tilezen/joerd/blob/master/docs/attribution.md'],
  ['geonames', 'https://www.geonames.org/export/'],
]);

export function registerMapIpc({ ipcMain, rendererUrl, getContents, store, fetchTile, openExternal }) {
  function handle(action, operation) {
    ipcMain.handle('spektr:map:' + action, async (event, ...args) => {
      checkMainSender(event, getContents(), rendererUrl);
      try {
        return { value: await operation(event, ...args) };
      } catch (error) {
        if (error.name === 'AbortError') return { cancelled: true };
        if (error instanceof MapRegionError || error instanceof MapProviderError) return { error: error.message };
        console.error('Операция с картой Spektr завершилась ошибкой', error);
        return { error: 'Не удалось выполнить операцию с картой.' };
      }
    });
  }

  handle('tile', (_event, region, key) => {
    if (!isMapTileKey(key)) throw new MapRegionError('Некорректный фрагмент карты.');
    return region === 'online' ? fetchTile(key) : store.readTile(region, key);
  });
  handle('list', () => store.list());
  handle('download', (event, area) => store.download(area, progress => {
    if (!event.sender.isDestroyed()) event.sender.send('spektr:map:progress', progress);
  }));
  handle('cancel', () => store.cancel());
  handle('remove', (_event, id) => store.remove(id));
  handle('credits', (_event, id) => {
    const url = credits.get(id);
    if (url) return openExternal(url);
  });
}
