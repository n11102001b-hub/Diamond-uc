# Diamond UC — starter project

Стартовый проект сайта и Telegram-бота на Cloudflare Workers + D1.

## Что уже работает
- Неоновый русскоязычный сайт.
- Каталог пакетов, читаемый из D1.
- Создание заказа с проверкой формата Player ID.
- Уведомление администратору в Telegram.
- Telegram webhook с `/start`, `/help`, `/status`.
- Секреты хранятся в Cloudflare secrets, а не в клиентском коде.

## Что намеренно выключено
- Приём платежей: endpoint возвращает `501`, пока не подключён платёжный провайдер и проверка подписи webhook.
- Автоматическая выдача UC: выключена, пока нет официального/разрешённого API поставщика.
- Цены в начальной базе равны 0, поэтому создание платных заказов блокируется.

Не включайте продажу, пока не проверены условия поставщика, права на перепродажу и требования платёжного провайдера. Для цифровых товаров внутри Telegram действуют отдельные правила Telegram Stars; не используйте внешнюю оплату в Telegram-боте в обход правил платформы.

## Требования
- Node.js 20+
- Cloudflare account
- Telegram account

## Локальный запуск
1. `npm install`
2. Создайте локальную D1 базу: `npm run db:migrate:local`
3. Скопируйте `.dev.vars.example` в `.dev.vars` и заполните тестовые значения.
4. `npm run dev`

## Публикация
1. `npx wrangler login`
2. `npm run db:create`
3. Вставьте `database_id` из вывода в `wrangler.toml`.
4. `npm run db:migrate:remote`
5. Добавьте секреты:
   - `npx wrangler secret put BOT_TOKEN`
   - `npx wrangler secret put WEBHOOK_SECRET`
   - `npx wrangler secret put ADMIN_TELEGRAM_ID`
   - `npx wrangler secret put SHOP_URL`
6. `npm run deploy`
7. Укажите адрес вашего Worker в `SHOP_URL` и повторно задайте secret, если он изменился.

## Настройка Telegram webhook
После деплоя выполните, подставив свои значения локально (не публикуйте токен/секрет):
`https://api.telegram.org/bot<BOT_TOKEN>/setWebhook?url=https://<WORKER_DOMAIN>/telegram/<WEBHOOK_SECRET>`

Замените `YourBotUsername` в `public/index.html` на username своего бота.

## Настройка каталога
Измените цены только после заключения договора/получения разрешения поставщика:
`npx wrangler d1 execute diamond-uc-db --remote --command "UPDATE products SET price_rub=99 WHERE id='uc60';"`

Цены выше — только пример, проверьте закупочную стоимость и правила продажи. Не устанавливайте выдуманные тарифы.

## Перед production
- Добавить rate limiting и CAPTCHA/антибот-защиту на создание заказов.
- Проверять подпись webhook платёжного провайдера и сумму/валюту/номер заказа на сервере.
- Сделать идемпотентную обработку оплаты по уникальному event ID.
- Добавить отдельную очередь доставки, повторы с backoff и журнал аудита.
- Подключать только поставщика UC, который письменно разрешает автоматизированное пополнение и предоставляет API.
- Не запрашивать пароль PUBG; Player ID достаточно, если таковы правила выбранного поставщика.
- Добавить политику конфиденциальности, условия продажи, возвраты и контакты поддержки.
