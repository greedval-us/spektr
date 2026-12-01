# Spektr

[![Проверки на Windows](https://github.com/greedval-us/spektr/actions/workflows/ci.yml/badge.svg?branch=main)](https://github.com/greedval-us/spektr/actions/workflows/ci.yml)
[![Node.js 24](https://img.shields.io/badge/Node.js-24-417E38?logo=nodedotjs&logoColor=white)](.nvmrc)
[![Electron 45](https://img.shields.io/badge/Electron-45-47848F?logo=electron&logoColor=white)](package.json)
[![Vue 3](https://img.shields.io/badge/Vue-3-35495E?logo=vuedotjs&logoColor=42B883)](src/renderer/App.vue)

Spektr — каркас настольного приложения для Windows. При запуске открывается одно окно с названием приложения.

## Запуск из исходников

Установите Git и Node.js 24. Из корня проекта установите зависимости и откройте приложение в режиме разработки.

```powershell
npm ci
npm run dev
```

В режиме разработки Vite обновляет интерфейс в открытом окне. После изменения основного процесса перезапустите приложение. Команда `npm start` собирает интерфейс и открывает его с диска.

## Структура проекта

| Каталог | Назначение |
| --- | --- |
| [src/main](src/main) | Основной процесс Electron создаёт окно, управляет его жизненным циклом и разрешениями |
| [src/renderer](src/renderer) | Стартовый экран Vue, точка входа HTML и стили |
| [src/shared](src/shared) | Настройки, общие для основного процесса и инструментов разработки |
| [scripts](scripts) | Запуск Electron и проверка состава Git |
| [tests](tests) | Проверки правил Git и открытия окна во временном профиле |
| [.github/workflows](.github/workflows) | Проверки на Windows для основной ветки и pull request |

## Проверки и сборка

| Команда | Результат |
| --- | --- |
| `npm run check` | Проверяет состав Git, запускает тесты, собирает интерфейс и открывает тестовое окно Electron |
| `npm run build` | Собирает интерфейс в `build/renderer/` |
| `npm run pack:win` | Создаёт распакованное приложение Windows x64 в `release/win-unpacked/` |
| `npm run build:win` | Создаёт установщик и переносимую версию Windows x64 в `release/` |

Правила изменения кода, проверки перед коммитом и включение локального Git-хука описаны в [руководстве по разработке](CONTRIBUTING.md).
