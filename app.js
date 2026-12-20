const productsEl = document.querySelector("#products");
const selectEl = document.querySelector("#product");
const form = document.querySelector("#order-form");
const resultEl = document.querySelector("#result");
let products = [];

function rub(value) {
  return new Intl.NumberFormat("ru-RU").format(value) + " ₽";
}

async function loadProducts() {
  try {
    const response = await fetch("/api/products");
    const data = await response.json();
    if (!response.ok) throw new Error(data.error || "Не удалось загрузить каталог");
    products = data.products || [];
    productsEl.innerHTML = "";
    selectEl.innerHTML = "";
    if (!products.length) {
      productsEl.innerHTML = '<p class="muted">Пакеты пока не настроены.</p>';
      return;
    }
    for (const p of products) {
      const card = document.createElement("button");
      card.type = "button";
      card.className = "product";
      card.innerHTML = `<span class="gem">💎</span><strong>${p.uc_amount} UC</strong><small>${p.price_rub > 0 ? rub(p.price_rub) : "Цена скоро появится"}</small>`;
      card.addEventListener("click", () => {
        selectEl.value = p.id;
        document.querySelectorAll(".product").forEach(x => x.classList.remove("active"));
        card.classList.add("active");
      });
      productsEl.append(card);
      const option = document.createElement("option");
      option.value = p.id;
      option.textContent = `${p.title} — ${p.price_rub > 0 ? rub(p.price_rub) : "цена не задана"}`;
      selectEl.append(option);
    }
  } catch (error) {
    productsEl.textContent = error.message;
  }
}

form.addEventListener("submit", async event => {
  event.preventDefault();
  resultEl.textContent = "";
  const button = form.querySelector("button");
  button.disabled = true;
  try {
    const response = await fetch("/api/orders", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        product_id: selectEl.value,
        player_id: document.querySelector("#player-id").value.trim()
      })
    });
    const data = await response.json();
    if (!response.ok) throw new Error(data.error || "Ошибка создания заказа");
    resultEl.textContent = `Заказ ${data.order.id} создан. Статус: ${data.order.status}`;
  } catch (error) {
    resultEl.textContent = error.message;
  } finally {
    button.disabled = false;
  }
});
document.querySelector("#year").textContent = new Date().getFullYear();
loadProducts();