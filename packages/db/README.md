# @repo/db

Единственное место миграций общей базы (ADR-008). Часть A: справочники
(`languages`, `countries`, `legal_entities`, `legal_documents`, `sites`),
`customers`, `customer_identities`, `consents`, `inquiries`, `outbox`,
функции `submit_inquiry` и `record_consent`. Каталог и коммерция — часть B.

## Миграции

В `supabase/migrations`, по порядку:

1. `reference` — справочники и `set_updated_at()`;
2. `customers` — покупатели, идентификаторы, согласия, `record_consent`;
3. `inquiries_outbox` — заявки, outbox, `submit_inquiry`;
4. `auth_link` — только Supabase: связь с `auth.users`, RLS, права ролей.

Миграции 1-3 — обычный SQL без схемы `auth` и ролей Supabase; их можно
применить к базе `directus`. Они повторяемы: `create ... if not exists`,
`create or replace`, триггеры пересоздаются. Уже существующая таблица не
изменяется: изменение колонок — новой миграцией.

`supabase/seed.sql` — 19 языков, 5 стран, 2 сайта; повторяем.

## Проверка

- `pnpm --filter @repo/db lint` — статические проверки миграций (без базы).
- `pnpm --filter @repo/db test` — одноразовый контейнер `supabase/postgres`
  (образ `DB_IMAGE`, по умолчанию `supabase/postgres:15.8.1.085`): миграции,
  повторный прогон, seed, тесты pgTAP из `supabase/tests`. Нужен Docker.
  `KEEP=1` оставляет контейнер.
