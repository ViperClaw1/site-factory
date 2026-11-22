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
  старше срока своей страны, возвращает `(erased, without_retention)`. Срок —
  поле профиля страны `countries.content_retention_days` (по
  `inquiries.country_code`, значение > 0); в коде значений нет, даже по
  умолчанию (`legal-framework.md`). `null` значит «не решено»: такие заявки
  автоматически не стираются, а считаются в `without_retention` (заявки без
  `country_code` и заявки стран с `null`) — задача по расписанию пишет это в
  лог. В seed сейчас у всех пяти стран `null`: в профилях
  `platform-standards/03-countries` поле пусто.
- В заявке обезличиваются `contact_name`, `contact_email`, `subject`,
  `message` (становится `[erased]`), `payload`; ставится `erased_at`.
  Остаются `kind`, сайт, `channel`, `campaign`, язык, страна, статус, даты.
- Остаётся и не обезличивается: строка клиента (как след со статусом
  `erased`), журнал `consents` (доказательство согласия и версии текста;
  персональных данных, кроме id клиента и случайного id из cookie, в нём
  нет, он append-only), события `outbox` (только id). Каждое стирание пишет
  в `outbox` события `customer.erased` и `inquiry.erased` — чтобы обработчик
  убрал копии во внешних системах.
- Вызов: только `service_role`, например
  `select erase_customer('<uuid>')` или
  `select * from erase_expired_inquiries()`.
