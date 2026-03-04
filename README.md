# Invoice Service (Node.js + Postgres + BullMQ + PDF + Mailgun)

Сервис принимает HTTP-запрос на генерацию инвойса, логгирует запрос в БД, вытягивает данные клиента/компании по email, асинхронно генерирует PDF и отправляет письмо с вложением.

## Стек
- Node.js + TypeScript + Express
- PostgreSQL (хранит запросы, клиентов/компании, инвойсы и PDF `bytea`)
- Redis + BullMQ (очереди `generate-pdf` и `send-email`)
- PDF: `html-pdf-node`
- Email: Mailgun (`mailgun.js`) + fallback в папку `./outbox` для локального демо
- Swagger/OpenAPI: `/docs`

## Быстрый старт (Docker Compose)

```bash
docker compose up --build
```

После старта:
- Swagger UI: `http://localhost:3000/docs`
- Health: `http://localhost:3000/health`

В БД засеяны данные:
- клиент: `client@example.com`

## Пример запроса

```bash
curl -X POST "http://localhost:3000/api/invoices" ^
  -H "Content-Type: application/json" ^
  -d "{\"email\":\"client@example.com\",\"currency\":\"USD\",\"items\":[{\"description\":\"Development work\",\"amount\":125},{\"description\":\"Consulting\",\"amountCents\":5000}]}"
```

Ответ будет `202 Accepted` и вернет `invoiceId`. Статус можно смотреть:

```bash
curl "http://localhost:3000/api/invoices/<invoiceId>"
```

Когда PDF будет готов:

```bash
curl -L "http://localhost:3000/api/invoices/<invoiceId>/pdf" --output invoice.pdf
```

## Mailgun

Чтобы реально отправлять письма, задайте переменные окружения (например через `.env` и прокиньте их в compose):
- `MAILGUN_API_KEY`
- `MAILGUN_DOMAIN`
- `MAILGUN_FROM`

Если Mailgun не настроен, но `EMAIL_DEV_FALLBACK=true`, worker вместо отправки сохранит PDF в `./outbox` и пометит инвойс как `emailed`.

## Структура
- `src/api.ts` — HTTP API + Swagger
- `src/worker.ts` — BullMQ workers
- `db/init.sql` — схема и seed-данные

