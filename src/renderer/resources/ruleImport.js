import { EXCEL_SIGNIFICANT_DIGITS, MEBIBYTE, ruleLimits } from '../../shared/config/ruleCatalog.js';

export const importText = {
  open: 'Импорт из файла',
  file: 'Файл Excel (.xlsx) или CSV',
  templateFormat: 'Формат шаблона',
  templateName: 'Шаблон слов и ID',
  downloadTemplate: 'Скачать шаблон',
  format: 'В первой строке укажите «Слово», «ID» или оба заголовка. Можно добавить «Приоритет» и «Комментарий». Каждая заполненная ячейка слова или ID создаёт отдельную запись.',
  excelHint: `Для Excel используется первый лист. ID длиннее ${EXCEL_SIGNIFICANT_DIGITS} цифр вводите в ячейки текстового формата.`,
  choose: 'Импортировать',
  reading: 'Чтение файла…',
  /** @param {number} count */
  previewTitle: count => `Предпросмотр строк (${count})`,
  previewPages: 'Страницы предпросмотра',
  sourceRow: 'Строка',
  saving: 'Сохранение записей…',
  /** @param {number} phrases @param {number} senders */
  ready: (phrases, senders) => `К импорту — слов и фраз: ${phrases}, ID: ${senders}.`,
  /** @param {number} added @param {number} duplicates */
  result: (added, duplicates) => `Добавлено: ${added}. Пропущено повторов: ${duplicates}.`,
  /** @param {number} row */
  interrupted: row => `Импорт прерван на строке ${row}. Файл можно загрузить повторно.`,
  unconfirmed: 'Сервер не подтвердил результат последнего пакета. Часть записей могла сохраниться. При повторном импорте дубликаты будут пропущены.',
  badExtension: 'Выберите файл с расширением .xlsx или .csv.',
  tooLarge: `Размер файла должен быть не больше ${ruleLimits.maxImportBytes / MEBIBYTE} МБ.`,
  largeWorkbook: `Распакованная книга больше ${ruleLimits.maxUnpackedWorkbookBytes / MEBIBYTE} МБ. Скопируйте колонки импорта в отдельный файл.`,
  tooMany: `Разделите файл на части максимум по ${ruleLimits.maxImportEntries} записей.`,
  badWorkbook: 'Не удалось прочитать книгу Excel. Проверьте, что это файл .xlsx без пароля.',
  badCsv: 'Не удалось прочитать CSV. Проверьте кавычки и разделители.',
  badFile: 'Не удалось прочитать файл.',
  headers: 'В первой строке нужен заголовок «Слово» или «ID».',
  duplicateHeader: 'У каждой колонки должен быть отдельный заголовок.',
  empty: 'В файле нет записей для импорта.',
  missingHeader: 'Проверьте заголовки заполненных колонок.',
  missingValue: 'Заполните слово или ID.',
  numericId: 'Задайте текстовый формат ячейки и заново введите полный ID.',
  badPriority: `Укажите целый приоритет от ${ruleLimits.minPriority} до ${ruleLimits.maxPriority}.`,
  badText: 'Проверьте текст ячейки.',
  /** @param {number} row @param {string} message */
  atRow: (row, message) => `Строка ${row}. ${message}`,
};
