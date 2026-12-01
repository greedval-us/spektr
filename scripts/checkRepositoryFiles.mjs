import { execFileSync } from 'node:child_process';

// Check the repository's own ignore rules even if the files were force-added.
const output = execFileSync('git', [
  'ls-files', '--cached', '--ignored', '--exclude-per-directory=.gitignore', '-z',
], { encoding: 'utf8' });
const paths = output.split('\0').filter(Boolean);

if (paths.length) {
  console.error('Уберите из индекса Git файлы, исключённые правилами проекта:');
  for (const path of paths) console.error(JSON.stringify(path));
  process.exitCode = 1;
} else {
  console.log('Индекс Git прошёл проверку.');
}
