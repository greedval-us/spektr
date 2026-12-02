import assert from 'node:assert/strict';
import { copyFileSync, readFileSync } from 'node:fs';
import { basename, join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';

export function databasePaths(directory) {
  return {
    created: join(directory, 'Новая база.sqlite'),
    selected: join(directory, 'Выбранная база.sqlite'),
    moved: join(directory, 'Перенесённая база.sqlite'),
    foreign: join(directory, 'Чужая база.sqlite'),
  };
}

// Replace only the OS chooser. The production renderer, IPC, database service
// and filesystem handle the selection, validation and persistence.
export function installDialogFixture(dialog) {
  let pending;
  function consume(action) {
    assert.equal(pending?.action, action, 'Приложение вызвало неожиданный файловый диалог.');
    const { path } = pending;
    pending = undefined;
    return path;
  }
  dialog.showOpenDialog = async () => {
    const path = consume('open');
    return { canceled: !path, filePaths: path ? [path] : [] };
  };
  dialog.showSaveDialog = async () => {
    const path = consume('create');
    return { canceled: !path, filePath: path };
  };
  return {
    expect(action, path) { assert.equal(pending, undefined); pending = { action, path }; },
    checkUsed() { assert.equal(pending, undefined, 'Кнопка должна вызвать нативный диалог.'); },
  };
}

export async function checkDatabase({ settle, click }, dialogs, paths, launch) {
  async function status(value, path) {
    await settle(([status, file]) => {
      const element = document.querySelector('[data-database-status]');
      return element?.dataset.databaseStatus === status &&
        (!file || element.innerText.includes(file));
    }, [value, path ? basename(path) : null]);
  }
  async function choose(action, path) {
    const selector = `button[data-database-action="${action}"]`;
    dialogs.expect(action, path);
    await click(selector);
    await settle(selector => !document.querySelector(selector).disabled, selector);
    dialogs.checkUsed();
  }

  if (launch === 'restart') {
    await status('ready', paths.selected);
    return;
  }
  if (launch === 'missing' || launch === 'unavailable') {
    await status(launch, launch === 'missing' ? paths.selected : paths.created);
    const recovery = launch === 'missing' ? paths.created : paths.moved;
    await choose('open', recovery);
    await status('ready', recovery);
    return;
  }

  await status('none');
  await choose('create');
  await status('none');
  await choose('create', paths.created);
  await status('ready', paths.created);
  assert.equal(readFileSync(paths.created).subarray(0, 16).toString('ascii'), 'SQLite format 3\0');
  const db = new DatabaseSync(paths.created, { readOnly: true });
  try {
    assert.equal(db.prepare('PRAGMA application_id').get().application_id, 0x53504b52);
  } finally {
    db.close();
  }
  copyFileSync(paths.created, paths.selected);
  await choose('open', paths.selected);
  await status('ready', paths.selected);
  await choose('open');
  await status('ready', paths.selected);

  const unrelated = new DatabaseSync(paths.foreign);
  try {
    unrelated.exec("CREATE TABLE example (note TEXT); INSERT INTO example VALUES ('контрольная запись')");
  } finally {
    unrelated.close();
  }
  const original = readFileSync(paths.foreign);
  await choose('open', paths.foreign);
  await settle(() => !!document.querySelector('main [role=alert]')?.textContent.trim());
  await status('ready', paths.selected);
  assert.deepEqual(readFileSync(paths.foreign), original, 'Чужая база должна сохраниться побайтно.');
}
