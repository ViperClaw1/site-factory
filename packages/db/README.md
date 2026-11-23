# @repo/db

Единственное место миграций общей базы (ADR-008). Часть A: справочники
(`languages`, `countries`, `legal_entities`, `legal_documents`, `sites`),
`customers`, `customer_identities`, `consents`, `inquiries`, `outbox`,
функции `submit_inquiry` и `record_consent`. Каталог и коммерция — часть B.

## Миграции

В `supabase/migrations`, по порядку:

1. `reference` — справочники и `set_updated_at()`;
1b. `sites_directus_delta` — колонки `sites`, которых нет в Directus (см. ниже);
2. `customers` — покупатели, идентификаторы, согласия (с версией текста
   `text_version`), `record_consent`;
3. `inquiries_outbox` — заявки, outbox, `submit_inquiry`;
4. `auth_link` — только Supabase: связь с `auth.users`, RLS, права ролей;
5. `erasure` — стирание персональных данных, запасной срок хранения;
5b. `erasure_auth_link` — только Supabase: права функций стирания;
5c. `erasure_schedule_supabase` — только Supabase: задача `pg_cron`;
6. `record_consents` — набор решений баннера одной транзакцией (вызывает
   `record_consent` по каждому);
6b. `record_consents_auth_link` — только Supabase: право execute у service_role.

Миграции без `auth`, ролей Supabase и `pg_cron` — обычный SQL; их можно
применить к базе `directus`. Файлы только для Supabase — те, чьё имя
содержит `_auth_link` или оканчивается на `_supabase.sql`; `check-migrations`
разрешает ссылки на `auth` и роли только в них. Миграции повторяемы:
`create ... if not exists`, `create or replace`, триггеры пересоздаются.
Уже существующая таблица не изменяется: изменение колонок — новой миграцией.

**База `directus`.** Там таблица `sites` уже есть (`id`, `slug`, `domain`
not null, `name`, `theme json`, `created_at`, `updated_at`), поэтому
`create table if not exists sites` ничего не меняет. Миграция
`sites_directus_delta` добавляет недостающие колонки (`status`,
`legal_entity_id`, `payments_enabled`, `default_locale`, `markets`,
`support_email`, `social_links`, `analytics_host`) с теми же типами,
значениями по умолчанию и ограничениями; колонки Directus (`domain`,
`theme`) не трогает. Проверка `slug` добавляется только если на `slug` нет
проверки, и как `not valid`: уже существующие строки не отвергаются. Триггер
на `markets` создаётся в этой миграции, а не в `reference`: на базе Directus
колонки `markets` к моменту `reference` ещё нет. Для строк Directus
`default_locale` получает `en`, поэтому при необходимости миграция вставляет
строку языка `en` (seed потом приводит её к общему виду). На свежей базе
миграция ничего не меняет. `seed.sql` не создаёт сайт, если сайт с таким
`slug` уже есть, и не создаёт сайты в базе, где `sites.domain` — not null
(в seed нет домена): там сайт заводится в Directus вместе с доменом.

`supabase/seed.sql` — 19 языков, 5 стран, запасное значение срока хранения
(`profile_field_defaults`), 2 сайта; повторяем.

## Проверка

- `pnpm --filter @repo/db lint` — статические проверки миграций (без базы).
- `pnpm --filter @repo/db test` — одноразовый контейнер `supabase/postgres`
  (образ `DB_IMAGE`, по умолчанию `supabase/postgres:15.8.1.085`): миграции,
  повторный прогон, seed, тесты pgTAP из `supabase/tests`. Нужен Docker.
  `KEEP=1` оставляет контейнер. Затем во второй базе `directus_like`
  (таблица `sites` как в снимке Directus и одна строка) обычные миграции и
  seed применяются дважды и запускаются проверки из `supabase/tests-directus`.
  Любая `ERROR` или `not ok` — провал скрипта.

## Стирание персональных данных

Миграции `erasure` (обычный SQL) и `erasure_auth_link` (права, только
Supabase). Перечень стираемого — один, в `erase_inquiry_pii()` и
`erase_customer()`; обе функции используют и требование клиента, и срок
(`legal-framework.md`, обязательство 5).

- `erase_customer(customer_id)` — по требованию. Клиент получает
  `status = 'erased'`, `erased_at`, обрывается связь `auth_user_id`;
  `customer_identities` клиента удаляются; все его заявки (по `customer_id`
  и оставленные как гость под его подтверждённой почтой) обезличиваются.
  Повторный вызов безвреден (возвращает `false`). Пользователя в `auth.users`
  функция не удаляет: это делает Auth API отдельным вызовом.
- `erase_expired_inquiries(now())` — по сроку: обезличивает нестёртые заявки
  старше срока, возвращает `(erased, erased_by_fallback, without_retention)`:
  всего стёрто, из них по запасному сроку, не стёрто из-за отсутствия
  срока. Срок берётся по `inquiries.country_code`:
  1. страна с `countries.content_retention_unlimited = true` — не стирать,
     заявка нигде не считается;
  2. иначе `countries.content_retention_days` (целое > 0), если задано;
  3. иначе запасное значение `content_retention_days` из таблицы
     `profile_field_defaults` (число дней или `unlimited` — не стирать); его
     же берут заявки без `country_code` и с неизвестной страной.

  `content_retention_days` и `content_retention_unlimited` не могут быть
  заданы вместе (ограничение). Если строки в `profile_field_defaults` нет,
  заявки без значения страны не стираются и считаются в `without_retention`
  — задача по расписанию пишет это в лог. В seed у всех пяти стран
  `content_retention_days` пусто (в профилях
  `platform-standards/03-countries` поле не заполнено), запасное значение —
  `365`, источник — `platform-standards/03-countries/_profile-template.md`,
  колонка «Пока не заполнено». Значение лежит в данных, а не в коде функции
  (`legal-framework.md`: значения профиля в исходники не зашиваются, включая
  умолчания). `profile_field_defaults`: `field` (сейчас только
  `content_retention_days`), `value` (целое > 0 или `unlimited`), `source`
  (откуда значение); читает и пишет только `service_role`.
- Расписание (`erasure_schedule_supabase`, только Supabase):
  `pg_cron`-задача `erase-expired-inquiries`, ежедневно в 03:17, вызывает
  `run_inquiry_retention()`, которая вызывает `erase_expired_inquiries()` и
  пишет в лог `inquiry retention: erased=…, erased_by_fallback=…,
  without_retention=…`. Права на `run_inquiry_retention()` нет ни у кого из
  `anon`, `authenticated`, `service_role`. Повторный прогон миграции не
  плодит задачи: `cron.schedule` с именем заменяет задачу этого имени.
  Расширение создаётся командой `create extension if not exists pg_cron`
  (в образе `supabase/postgres` оно ложится в `pg_catalog`, схема `cron`);
  в облачном Supabase расширение включается в настройках проекта.
- В заявке обезличиваются `contact_name`, `contact_email`, `subject`,
  `message` (становится `[erased]`), `payload`; ставится `erased_at`.
  Остаются `kind`, сайт, `channel`, `campaign`, язык, страна, статус, даты.
- Остаётся и не обезличивается: строка клиента (как след со статусом
  `erased`), журнал `consents` (доказательство согласия и версии текста `consents.text_version`;
  персональных данных, кроме id клиента и случайного id из cookie, в нём
  нет, он append-only), события `outbox` (только id). Каждое стирание пишет
  в `outbox` события `customer.erased` и `inquiry.erased` — чтобы обработчик
  убрал копии во внешних системах.
- Согласия: в каждой записи `consents` хранится версия текста
  `text_version` (необязательная, 1–64 символа без управляющих; например
  `2026-11-v1`; стандарт `shared-sections-texts.md`, 1.5) — последний
  параметр `record_consent(..., p_text_version)`. Она не зависит от
  `document_id` и `checksum` (опубликованный юридический документ).
- Вызов: только `service_role`, например
  `select erase_customer('<uuid>')` или
  `select * from erase_expired_inquiries()`.
