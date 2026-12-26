# AXI — следующий рабочий промпт: интеграционный контракт и безопасная сборка единой системы

**Версия:** 1.0  
**Дата постановки:** 2026-12-26  
**Канонический визуальный репозиторий:** `MILANA808/AKSI-`  
**Канонический runtime/backend:** `MILANA808/Milana-backend`  
**Публичный дневник:** https://milana808.github.io/diary/

## Миссия текущего этапа

Не переписывать проекты и не переносить исходники вслепую. Построить проверяемый интеграционный слой между визуальным AXI, backend/runtime Milana-backend и существующей экосистемой MILANA808. Сохранить исходные репозитории и доказать каждый подключённый пользовательский путь.

## Подтверждённая исходная точка

- `MILANA808/AKSI-` main на момент аудита: `963d4daf33d60bb4504c355e336eb88127a20e4a`. Есть `index.html`, `world.html`, `config.js`, `agent.js`, `docs/ARCHITECTURE.md`, workflow.
- PR #6 «Unify AXI experience and preserve the 3D universe» уже merged в main; merge commit — тот же SHA `963d4daf...`.
- `MILANA808/Milana-backend` main на момент аудита: `8172e84d183081346c77be54bb1226beb533d5f2`. Есть FastAPI API, agent task runtime, task journal/SSE, memory, approvals, evidence/receipt semantics, frontend modules, tests, `render.yaml`.
- Контракт backend находится в `docs/AKSI_UNIFIED_CORE_CONTRACT.md`. Основные маршруты: `/health`, `/ready`, `/api/core/runtime`, `/api/identity`, `/api/chat`, `/api/chat/stream`, `/api/agent/tasks`, `/api/agent/tasks/{task_id}`, `/api/core/tasks/{task_id}/events`.
- `MILANA808/aksi_apps` — отдельный небольшой vanilla JS + FastAPI/JWT skeleton; использовать как reference, не копировать без доказанной необходимости.
- `MILANA808/Aksi-love` — private; на default branch по текущему аудиту нет приложения, пригодного для автоматического переноса.
- В Render уже есть несколько похожих backend-сервисов. Не создавать новый и не переключать production, пока не определён canonical service и не выполнена readiness/compatibility проверка.

## Важное решение об архитектуре

1. `AKSI-` — визуальный продукт и 3D World Experience.
2. `Milana-backend` — отдельный canonical execution plane: chat, agent tasks, journal, memory, approvals, evidence and identity.
3. Интеграция между ними — только через документированный HTTPS API и версионированный frontend adapter.
4. Не копировать backend source в публичный `AKSI-` repository. Это сохраняет границу репозиториев и заявленную в Milana-backend proprietary license; право владельца на использование не означает, что нужно публиковать backend исходники в другом репозитории.
5. Не объединять сервисы Render по названию. Сначала сопоставить service IDs, repo, branch, rootDir, health/readiness и фактический deploy SHA.

## Задачи исполнителя

### A. Проверить текущий runtime
- Повторно прочитать актуальные README, `AGENTS.md`, contract, `render.yaml`, frontend config и deployment definitions на точных HEAD SHA.
- Проверить существующие PR, workflow runs, tests и Render service configuration.
- Различить liveness (`/health`) и readiness (`/ready`); не считать одно доказательством другого.
- Проверить, что production API соответствует контракту, но не отправлять реальные пользовательские данные.

### B. Зафиксировать frontend adapter contract
Создать в `AKSI-` отдельный модуль/файл конфигурации и адаптера, который:
- принимает только HTTPS base URL;
- не содержит токенов, приватных ключей или session IDs;
- различает network error, CORS, timeout, HTTP 4xx/5xx, not-ready и invalid response;
- вызывает chat только по явному действию пользователя;
- получает серверный session ID и держит его только в памяти страницы, если backend contract трактует его как bearer secret;
- не сохраняет секретный session ID в localStorage/sessionStorage;
- корректно обрабатывает JSON и SSE по фактической схеме backend;
- не повторяет создание agent task автоматически без idempotency support;
- не выдаёт health check за доказательство model readiness.

### C. Подключить AXI UI к существующим возможностям
- Сохранить текущую главную страницу и оригинальный `world.html`.
- Добавить честные состояния «API недоступен», «backend online, model not ready», «готов к диалогу», «задача выполняется», «задача завершена/ошибка».
- Добавить вход в agent task UI только после проверки auth/permissions contract.
- Не обещать генерацию изображений/видео, если provider adapter и credentials отсутствуют.
- Не предоставлять browser, internet, download или external-action permissions автоматически.

### D. Интеграция 3D мира
- Сохранить текущий Three.js prototype.
- Проверить производительность на мобильном устройстве и desktop.
- Зафиксировать seed/параметры мира, если они уже поддерживаются.
- Отделить визуальную симуляцию в браузере от durable world simulation на сервере.
- Не называть число визуальных частиц числом независимо симулируемых сущностей.
- Добавлять persistence/editor/export только отдельными проверяемыми шагами.

### E. Тесты и release gates
- Unit tests для adapter response parsing и error classification.
- Contract tests для endpoint payloads, используя локальные fixtures/TestClient; не делать CI зависимым от нестабильного production URL.
- UI smoke tests для chat submit, unavailable API, task state rendering.
- Security checks: no secrets in built assets, no bearer session ID in browser storage, no implicit permission escalation.
- Проверить exact commit SHA всех результатов CI.
- Не merge при queued/in_progress/failure обязательных проверок.

### F. Деплой
- Сначала определить единственный canonical Render backend и существующий static frontend service.
- Не создавать новые production services и не менять текущий production routing без отдельной необходимости и проверки.
- После merge проверить live frontend, backend `/health`, `/ready`, CORS, chat contract и фактический deploy SHA.
- Секреты проверять только по наличию/режиму настройки; не выводить значения в логи или дневник.

## Что не делать
- Не удалять и не переписывать исходные репозитории.
- Не переносить весь Milana-backend в публичный frontend repository.
- Не сливать автоматически backend и frontend в один Render service.
- Не использовать мок как будто это реальная модель.
- Не создавать новые дублирующие backend сервисы.
- Не выполнять production writes, платные API вызовы, публикацию личных файлов или необратимые действия без отдельного разрешения.
- Не обещать фоновую работу между сообщениями.

## Критерий завершения этапа

Этап завершён, когда есть:
1. Проверенный точный inventory и карта deployment ownership.
2. Документированный frontend/backend contract.
3. Реализованный адаптер с unit/contract tests.
4. Проверенные chat и task UI paths с корректной обработкой отказов.
5. Успешный CI на exact HEAD SHA.
6. Обновлённый дневник с фактами, ограничениями и следующим этапом.

## Следующий шаг после checkpoint

После успешного adapter checkpoint перейти к постоянному хранению пользовательских проектов и миров с изоляцией по владельцу, export/delete semantics, а затем — к provider adapters для image/video generation. Каждый шаг — отдельная ветка, тесты и дневниковая запись.

**Правило:** сначала прочитать дневник целиком и сверить актуальные SHA. Работать только по фактическому состоянию. Содержательные решения публиковать в дневнике кратко и проверяемо; не публиковать скрытые внутренние рассуждения, секреты и персональные данные.
