const json = (data, status = 200) =>
  new Response(JSON.stringify(data), {
    status,
    headers: { "content-type": "application/json; charset=utf-8", "cache-control": "no-store" }
  });

const corsHeaders = {
  "access-control-allow-origin": "*",
  "access-control-allow-methods": "GET,POST,OPTIONS",
  "access-control-allow-headers": "content-type,x-webhook-secret"
};

function withCors(response) {
  const headers = new Headers(response.headers);
  for (const [k, v] of Object.entries(corsHeaders)) headers.set(k, v);
  return new Response(response.body, { status: response.status, headers });
}

function validPlayerId(value) {
  return typeof value === "string" && /^[0-9]{5,20}$/.test(value);
}

function safeText(value, max = 80) {
  return String(value ?? "").replace(/[<>&]/g, "").slice(0, max);
}

async function telegram(env, method, payload) {
  if (!env.BOT_TOKEN) throw new Error("BOT_TOKEN is not configured");
  const res = await fetch(`https://api.telegram.org/bot${env.BOT_TOKEN}/${method}`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(payload)
  });
  const data = await res.json();
  if (!data.ok) throw new Error("Telegram API request failed");
  return data;
}

async function notifyAdmin(env, text) {
  if (!env.ADMIN_TELEGRAM_ID) return;
  await telegram(env, "sendMessage", {
    chat_id: env.ADMIN_TELEGRAM_ID,
    text,
    disable_web_page_preview: true
  });
}

async function getProducts(env) {
  return env.DB.prepare(
    "SELECT id, title, uc_amount, price_rub FROM products WHERE active = 1 ORDER BY uc_amount"
  ).all();
}

async function createOrder(env, input, telegramUser = null) {
  const playerId = String(input.player_id ?? "").trim();
  const productId = String(input.product_id ?? "");
  if (!validPlayerId(playerId)) throw new Error("Player ID должен содержать от 5 до 20 цифр.");
  const product = await env.DB.prepare(
    "SELECT id, title, uc_amount, price_rub FROM products WHERE id = ? AND active = 1"
  ).bind(productId).first();
  if (!product) throw new Error("Такой пакет UC сейчас недоступен.");
  if (!Number.isInteger(product.price_rub) || product.price_rub <= 0) {
    throw new Error("Продажи пока не включены: администратор ещё не настроил цены и оплату.");
  }
  const id = `DUC-${crypto.randomUUID().replaceAll("-", "").slice(0, 12).toUpperCase()}`;
  await env.DB.prepare(`
    INSERT INTO orders
    (id, telegram_user_id, telegram_username, player_id, product_id, product_title, uc_amount, price_rub, status)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'PENDING_PAYMENT')
  `).bind(
    id,
    telegramUser?.id ? String(telegramUser.id) : null,
    telegramUser?.username ? safeText(telegramUser.username, 64) : null,
    playerId, product.id, product.title, product.uc_amount, product.price_rub
  ).run();
  await notifyAdmin(env,
    `Новый заказ ${id}\nПакет: ${product.title}\nPlayer ID: ${playerId}\nСумма: ${product.price_rub} ₽\nСтатус: ожидает оплаты`);
  return { id, status: "PENDING_PAYMENT", product: product.title, price_rub: product.price_rub };
}

async function handleTelegram(update, env) {
  const message = update.message;
  if (!message?.chat?.id) return json({ ok: true });
  const chatId = message.chat.id;
  const text = String(message.text ?? "").trim();

  if (text === "/start") {
    await telegram(env, "sendMessage", {
      chat_id: chatId,
      text: "Добро пожаловать в Diamond UC 💎\n\nКаталог и оформление заказа доступны на сайте. Здесь также можно проверить статус заказа командой:\n/status DUC-XXXXXXXXXXXX",
      reply_markup: {
        inline_keyboard: [[{ text: "Открыть магазин", url: env.SHOP_URL || "https://example.com" }]]
      }
    });
    return json({ ok: true });
  }

  if (text.startsWith("/status ")) {
    const orderId = text.slice(8).trim().toUpperCase();
    if (!/^DUC-[A-F0-9]{12}$/.test(orderId)) {
      await telegram(env, "sendMessage", { chat_id: chatId, text: "Проверь номер заказа. Пример: /status DUC-12AB34CD56EF" });
      return json({ ok: true });
    }
    const order = await env.DB.prepare(
      "SELECT id, product_title, price_rub, status, created_at FROM orders WHERE id = ? AND telegram_user_id = ?"
    ).bind(orderId, String(message.from.id)).first();
    await telegram(env, "sendMessage", {
      chat_id: chatId,
      text: order
        ? `Заказ: ${order.id}\nПакет: ${order.product_title}\nСумма: ${order.price_rub} ₽\nСтатус: ${order.status}\nСоздан: ${order.created_at}`
        : "Заказ не найден. Проверить можно только заказы, созданные из этого Telegram-аккаунта."
    });
    return json({ ok: true });
  }

  if (text === "/help") {
    await telegram(env, "sendMessage", { chat_id: chatId, text: "Команды:\n/start — магазин\n/status НОМЕР — статус заказа\n/help — помощь" });
    return json({ ok: true });
  }

  await telegram(env, "sendMessage", { chat_id: chatId, text: "Напиши /start, чтобы открыть Diamond UC." });
  return json({ ok: true });
}

export default {
  async fetch(request, env) {
    if (request.method === "OPTIONS") return withCors(new Response(null, { status: 204 }));
    const url = new URL(request.url);

    try {
      if (url.pathname === "/api/products" && request.method === "GET") {
        const result = await getProducts(env);
        return withCors(json({ products: result.results ?? [] }));
      }

      if (url.pathname === "/api/orders" && request.method === "POST") {
        const body = await request.json();
        const order = await createOrder(env, body);
        return withCors(json({ order }, 201));
      }

      // Telegram webhook: configure the webhook URL with WEBHOOK_SECRET in its path.
      if (url.pathname === `/telegram/${env.WEBHOOK_SECRET}` && request.method === "POST") {
        const update = await request.json();
        return await handleTelegram(update, env);
      }

      // Payment callbacks must be signed and verified by your payment provider.
      // This endpoint intentionally does not mark orders as PAID or deliver UC.
      if (url.pathname === "/api/payment/webhook" && request.method === "POST") {
        return withCors(json({
          error: "PAYMENT_PROVIDER_NOT_CONFIGURED",
          message: "Подключите официальный платёжный провайдер и проверку его подписи перед включением оплаты."
        }, 501));
      }

      // Fulfillment is intentionally disabled until an authorized UC supplier API is configured.
      if (url.pathname === "/api/fulfillment" && request.method === "POST") {
        return withCors(json({
          error: "UC_SUPPLIER_NOT_CONFIGURED",
          message: "Автоматическая выдача отключена: нет подтверждённого API поставщика UC."
        }, 501));
      }

      return env.ASSETS.fetch(request);
    } catch (error) {
      const message = error instanceof Error ? error.message : "Внутренняя ошибка";
      return withCors(json({ error: message }, 400));
    }
  }
};