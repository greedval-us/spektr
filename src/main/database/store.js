import { randomUUID } from 'node:crypto';
import {
  constants, copyFileSync, mkdirSync, mkdtempSync, readFileSync, renameSync,
  rmSync, statSync, writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { isAbsolute, join, relative, resolve } from 'node:path';
import { DatabaseSync } from 'node:sqlite';

// SQLite stores these two values in its file header. SPKR identifies our
// format without adding a table to a newly created, empty workspace.
const applicationId = 0x53504b52;
const formatVersion = 1;

export class DatabaseError extends Error {}

function inspectFile(file) {
  try {
    if (!statSync(file).isFile()) throw new DatabaseError('Выберите файл базы данных Spektr.');
    const database = new DatabaseSync(file, { readOnly: true });
    try {
      if (database.prepare('PRAGMA application_id').get().application_id !== applicationId) {
        throw new DatabaseError('Выбранный файл не является базой данных Spektr.');
      }
      if (database.prepare('PRAGMA user_version').get().user_version !== formatVersion) {
        throw new DatabaseError('Эта версия формата базы не поддерживается.');
      }
      database.prepare('SELECT name FROM sqlite_schema LIMIT 1').get();
    } finally {
      database.close();
    }
  } catch (error) {
    if (error.code === 'ENOENT' || error.code === 'ENOTDIR') {
      return { status: 'missing', message: 'Файл базы данных не найден.' };
    }
    return {
      status: 'unavailable',
      message: error instanceof DatabaseError ? error.message : 'Не удалось прочитать файл базы данных Spektr.',
    };
  }
  return { status: 'ready' };
}

function createFile(file) {
  const staging = mkdtempSync(join(tmpdir(), 'spektr-sqlite-'));
  try {
    const source = join(staging, 'new.sqlite');
    const database = new DatabaseSync(source);
    try {
      database.exec(`BEGIN; PRAGMA application_id = ${applicationId}; PRAGMA user_version = ${formatVersion}; COMMIT;`);
    } finally {
      database.close();
    }
    // Publish only after SQLite has closed the new database. EXCL also
    // protects a file created by someone else after the save dialog closed.
    copyFileSync(source, file, constants.COPYFILE_EXCL);
  } catch (error) {
    if (error.code === 'EEXIST') throw new DatabaseError('Файл уже существует. Выберите другое имя для новой базы.');
    throw new DatabaseError('Не удалось создать файл базы. Проверьте доступ к выбранной папке.');
  } finally {
    rmSync(staging, { recursive: true, force: true });
  }
}

export function createDatabaseStore(profile) {
  const locationFile = join(profile, 'database-location.json');

  function read() {
    let file;
    try {
      const location = JSON.parse(readFileSync(locationFile, 'utf8'));
      if (typeof location?.path !== 'string' || !isAbsolute(location.path)) {
        return { status: 'unavailable', path: null };
      }
      file = location.path;
    } catch (error) {
      return { status: error.code === 'ENOENT' ? 'none' : 'unavailable', path: null };
    }
    return { status: inspectFile(file).status, path: file };
  }

  function select(path, create) {
    if (typeof path !== 'string' || !isAbsolute(path)) throw new DatabaseError('Выберите полный путь к файлу базы.');
    const file = resolve(path);
    if ([locationFile, join(profile, 'settings.json')].some(reserved => relative(reserved, file) === '')) {
      throw new DatabaseError('Выберите для базы имя, отличное от имени служебного файла Spektr.');
    }
    if (create) {
      createFile(file);
    } else {
      const result = inspectFile(file);
      if (result.status !== 'ready') throw new DatabaseError(result.message);
    }

    const temporary = join(profile, `database-location-${randomUUID()}.tmp`);
    try {
      mkdirSync(profile, { recursive: true });
      try {
        writeFileSync(temporary, JSON.stringify({ path: file }) + '\n', { flag: 'wx', mode: 0o600, flush: true });
        renameSync(temporary, locationFile);
      } catch (error) {
        rmSync(temporary, { force: true });
        throw error;
      }
    } catch {
      throw new DatabaseError(create
        ? 'База создана, но сохранить её путь не удалось. Проверьте доступ к профилю Spektr и выберите созданный файл.'
        : 'Не удалось сохранить выбранный путь. Проверьте доступ к профилю Spektr.');
    }
    return { status: 'ready', path: file };
  }

  return { read, open: file => select(file, false), create: file => select(file, true) };
}
