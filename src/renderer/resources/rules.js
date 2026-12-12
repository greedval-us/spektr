import { ruleLimits } from '../../shared/config/ruleCatalog.js';
import { MAX_TARGET_ID } from '../../shared/config/telegram.js';

export const ruleTabs = [
  { id: 'entries', label: 'Записи' },
  { id: 'collections', label: 'Коллекции' },
];

export const rulesText = {
  add: 'Добавить запись',
  edit: 'Изменить',
  editRule: 'Изменить запись',
  remove: 'Удалить',
  save: 'Сохранить',
  kind: 'Тип записи',
  phrase: 'Слово или фраза',
  sender: 'ID отправителя',
  badSenderId: `ID должен быть положительным целым числом до ${MAX_TARGET_ID}.`,
  priority: 'Приоритет',
  comment: 'Комментарий',
  collection: 'Коллекция',
  all: 'Все коллекции',
  none: 'Без коллекции',
  disabled: 'Отключена',
  createCollection: 'Создать коллекцию',
  rename: 'Переименовать',
  renameCollection: 'Переименовать коллекцию',
  collectionName: 'Название коллекции',
  nameSizeError: `Сократите название до ${ruleLimits.maxCollectionNameBytes} байт в UTF-8.`,
  empty: 'Записей пока нет.',
  emptyCollection: 'В этой коллекции пока нет записей.',
  noCollections: 'Коллекций пока нет.',
  loading: 'Загрузка…',
  navigation: 'Страницы записей',
  collectionNavigation: 'Страницы коллекций',
  search: 'Поиск по названию',
  /** @param {string} label */
  searchIn: label => 'Поиск в поле «' + label + '»',
  noResults: 'По этому запросу ничего не найдено.',
  restored: 'Черновик восстановлен. Проверьте данные перед сохранением.',
  catalogChanged: 'Список изменился. Показана первая страница.',
  /** @param {string} value */
  removeRule: value => 'Удалить запись «' + value + '»?',
  /** @param {string} name */
  removeCollection: name => 'Удалить коллекцию «' + name + '»?',
  collectionEffect: 'Записи из этой коллекции останутся в общем списке без коллекции.',
  /** @param {number} count */
  count: count => 'Записей: ' + count,
  /** @param {number} value */
  priorityLabel: value => 'Приоритет ' + value,
  ruleSaved: 'Запись сохранена.',
  ruleRemoved: 'Запись удалена.',
  collectionSaved: 'Коллекция сохранена.',
  collectionRemoved: 'Коллекция удалена.',
  loadFailed: 'Не удалось загрузить список.',
  changeFailed: 'Не удалось сохранить изменения.',
};
