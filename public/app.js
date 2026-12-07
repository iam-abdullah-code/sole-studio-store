const $ = (selector) => document.querySelector(selector);

const money = (value) =>
  new Intl.NumberFormat("en-US", { maximumFractionDigits: 0 }).format(value);

const escapeHtml = (value) =>
  String(value ?? "").replace(/[&<>"']/g, (ch) =>
    ({
      "&": "&amp;",
      "<": "&lt;",
      ">": "&gt;",
      '"': "&quot;",
      "'": "&#39;",
    })[ch],
  );

const FALLBACK_PRODUCTS = [
  {
    id: "atelier-01",
    name: "Atelier Low",
    category: "Lifestyle",
    price: 185,
    oldPrice: null,
    color: "Ivory / Sand",
    tag: "Signature",
    rating: 4.9,
    sizes: [40, 41, 42, 43, 44, 45, 46],
    art: "cream",
    description:
      "A refined low-top sneaker with a clean profile, soft lining and understated detailing.",
  },
  {
    id: "court-02",
    name: "Court Édition",
    category: "Lifestyle",
    price: 210,
    oldPrice: null,
    color: "Chalk / Cognac",
    tag: "New season",
    rating: 4.8,
    sizes: [40, 41, 42, 43, 44, 45, 46],
    art: "tan",
    description:
      "A court-inspired silhouette elevated with considered proportions and a warm leather-like finish.",
  },
  {
    id: "form-03",
    name: "Form Runner",
    category: "Running",
    price: 195,
    oldPrice: null,
    color: "Stone / Slate",
    tag: "Lightweight",
    rating: 4.9,
    sizes: [40, 41, 42, 43, 44, 45, 46],
    art: "blue",
    description:
      "A streamlined everyday runner balancing a sculpted sole with breathable comfort.",
  },
  {
    id: "monarch-04",
    name: "Monarch High",
    category: "Lifestyle",
    price: 245,
    oldPrice: null,
    color: "Espresso / Bone",
    tag: "Limited edition",
    rating: 4.7,
    sizes: [40, 41, 42, 43, 44, 45, 46],
    art: "green",
    description:
      "A considered high-top with a confident shape, tonal palette and structured support.",
  },
  {
    id: "motion-05",
    name: "Motion Knit",
    category: "Everyday",
    price: 175,
    oldPrice: null,
    color: "Charcoal / Fog",
    tag: "Everyday essential",
    rating: 4.8,
    sizes: [40, 41, 42, 43, 44, 45, 46],
    art: "black",
    description:
      "A flexible knit upper and minimal profile for refined, all-day versatility.",
  },
  {
    id: "atelier-06",
    name: "Atelier Suede",
    category: "Everyday",
    price: 225,
    oldPrice: null,
    color: "Moss / Taupe",
    tag: "Premium material",
    rating: 5.0,
    sizes: [40, 41, 42, 43, 44, 45, 46],
    art: "tan",
    description:
      "A tactile suede-inspired finish meets a quiet silhouette made for elevated daily dressing.",
  },
];

function storageGet(key, fallback = null) {
  try {
    return localStorage.getItem(key) ?? fallback;
  } catch {
    return fallback;
  }
}

function storageSet(key, value) {
  try {
    localStorage.setItem(key, value);
  } catch {
    // Ignore storage errors in restricted browsing contexts
  }
}

function loadSavedCart() {
  try {
    const parsed = JSON.parse(storageGet("veran-cart-v1", "[]"));
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter(
        (i) =>
          i &&
          typeof i.productId === "string" &&
          Number.isInteger(Number(i.size)) &&
          Number.isInteger(Number(i.quantity)) &&
          Number(i.quantity) > 0,
      )
      .map((i) => ({
        productId: i.productId,
        size: Number(i.size),
        quantity: Number(i.quantity),
      }));
  } catch {
    return [];
  }
}

let products = [];
let cart = loadSavedCart();
let activeCategory = "All";
let toastTimer;
let apiBase = "";
let isOfflinePreview = false;
let activeModalProduct = null;
let activeModalSize = 42;
let lastFocusBeforeCart = null;

function shoeArt(art) {
  const palettes = {
    lime: ["#eef0d8", "#b9ce67", "#f4f1e6"],
    cream: ["#fff8e7", "#d7cdb7", "#fffdf5"],
    blue: ["#dce7ed", "#718d9d", "#f4f5f0"],
    tan: ["#e9d7b8", "#b98b58", "#f8f0dd"],
    green: ["#dce0cf", "#8c9b79", "#f1f0e5"],
    black: ["#535750", "#20231f", "#777d70"],
  };
  const p = palettes[art] || palettes.lime;
  return `<div class="shoe-art" aria-hidden="true"><div class="shoe-upper" style="background:linear-gradient(140deg,${p[0]},${p[1]})"></div><div class="shoe-sole" style="background:${p[2]}"></div><div class="shoe-laces"></div></div>`;
}

function persistCart() {
  storageSet("veran-cart-v1", JSON.stringify(cart));
}

function showToast(message) {
  const el = $("#toast");
  el.textContent = message;
  el.classList.add("show");
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.classList.remove("show"), 2300);
}

async function fetchJson(url, options = {}) {
  const response = await fetch(url, {
    headers: { "Content-Type": "application/json" },
    ...options,
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    throw new Error(data.error || "Something went wrong. Please try again.");
  }
  return data;
}

async function ensureApiReady() {
  if (!isOfflinePreview) return true;
  const candidates = [];
  if (window.location.protocol !== "file:") candidates.push("");
  if (window.location.origin !== "http://localhost:3000") {
    candidates.push("http://localhost:3000");
  }
  for (const base of candidates) {
    try {
      await fetchJson(`${base}/api/health`);
      apiBase = base;
      isOfflinePreview = false;
      return true;
    } catch {
      // Try next candidate
    }
  }
  return false;
}

async function api(path, options = {}) {
  if (isOfflinePreview) {
    const recovered = await ensureApiReady();
    if (!recovered) {
      throw new Error(
        'Local API server is offline. Run "npm start" and open http://localhost:3000 to submit.',
      );
    }
  }
  return fetchJson(`${apiBase}${path}`, options);
}

function shippingFee(subtotal, method) {
  if (!subtotal) return 0;
  return method === "express" ? 30 : subtotal >= 250 ? 0 : 15;
}

function updateCheckoutTotal() {
  const subtotal = cartSubtotal();
  const method = $("#shippingMethodSelect")?.value || "standard";
  $("#checkoutTotal").textContent =
    `$${money(subtotal + shippingFee(subtotal, method))}`;
}

function renderProducts() {
  const query =
    activeCategory === "All"
      ? [...products]
      : products.filter((p) => p.category === activeCategory);
  const sort = $("#sortSelect").value;
  if (sort === "low") query.sort((a, b) => a.price - b.price);
  if (sort === "high") query.sort((a, b) => b.price - a.price);

  $("#productGrid").innerHTML =
    query
      .map(
        (p) => `
    <article class="product-card">
      <div class="product-visual" data-product="${escapeHtml(p.id)}" tabindex="0" role="button" aria-label="View details and choose size for ${escapeHtml(p.name)}">
        <span class="product-tag">${escapeHtml(p.tag)}</span>${shoeArt(p.art)}
        <button type="button" class="quick-add" data-add="${escapeHtml(p.id)}" aria-label="Add ${escapeHtml(p.name)} to bag">+</button>
      </div>
      <div class="product-meta">
        <div>
          <h3>${escapeHtml(p.name)}</h3>
          <p>${escapeHtml(p.category)} · ${escapeHtml(p.color)}</p>
        </div>
        <div class="product-price">$${money(p.price)}${p.oldPrice ? `<span class="old-price">$${money(p.oldPrice)}</span>` : ""}</div>
      </div>
    </article>`,
      )
      .join("") || '<p class="loading">No pairs in this category yet.</p>';
}

function pruneCart() {
  cart = cart.filter((item) => {
    const product = products.find((p) => p.id === item.productId);
    return product && product.sizes.includes(Number(item.size)) && item.quantity > 0;
  });
}

function cartCount() {
  return cart.reduce((n, i) => n + i.quantity, 0);
}

function cartSubtotal() {
  return cart.reduce(
    (sum, i) =>
      sum +
      (products.find((p) => p.id === i.productId)?.price || 0) * i.quantity,
    0,
  );
}

function updateCart() {
  const count = cartCount();
  const subtotal = cartSubtotal();
  $("#cartCount").textContent = count;
  $("#drawerCount").textContent = `(${count})`;
  $("#cartSubtotal").textContent = `$${money(subtotal)}`;
  updateCheckoutTotal();

  $("#cartItems").innerHTML = cart.length
    ? cart
        .map((item) => {
          const p = products.find((x) => x.id === item.productId);
          if (!p) return "";
          const sizeOptions = p.sizes
            .map(
              (s) =>
                `<option value="${s}"${s === item.size ? " selected" : ""}>EU ${s}</option>`,
            )
            .join("");
          return `<div class="cart-line">
            <div class="cart-thumb">${shoeArt(p.art)}</div>
            <div>
              <h4>${escapeHtml(p.name)}</h4>
              <div class="cart-line-meta">
                <select class="size-select" data-size-for="${escapeHtml(p.id)}|${item.size}" aria-label="Shoe size for ${escapeHtml(p.name)}">${sizeOptions}</select>
                <span>$${money(p.price)}</span>
              </div>
              <div class="quantity">
                <button type="button" data-qty="${escapeHtml(p.id)}|${item.size}|-1" aria-label="Decrease quantity">−</button>
                <span>${item.quantity}</span>
                <button type="button" data-qty="${escapeHtml(p.id)}|${item.size}|1" aria-label="Increase quantity">+</button>
              </div>
            </div>
            <span class="line-price">$${money(p.price * item.quantity)}</span>
          </div>`;
        })
        .join("")
    : '<p class="empty-bag">Your bag is taking a breather.</p>';

  const percent = Math.min(100, (subtotal / 250) * 100);
  $("#shippingBar").style.width = `${percent}%`;
  $("#shippingPercent").textContent = `${Math.round(percent)}%`;
  $("#shippingMessage").textContent =
    subtotal >= 250
      ? "You unlocked complimentary delivery"
      : `$${money(Math.max(0, 250 - subtotal))} away from free delivery`;
  persistCart();
}

function openCart() {
  lastFocusBeforeCart = document.activeElement;
  $("#overlay").classList.add("show");
  $("#cartDrawer").classList.add("show");
  $("#cartDrawer").setAttribute("aria-hidden", "false");
  $("#cartClose").focus();
}

function closeCart({ restoreFocus = true } = {}) {
  const wasOpen = $("#cartDrawer").classList.contains("show");
  $("#overlay").classList.remove("show");
  $("#cartDrawer").classList.remove("show");
  $("#cartDrawer").setAttribute("aria-hidden", "true");
  if (wasOpen && restoreFocus && lastFocusBeforeCart instanceof HTMLElement) {
    lastFocusBeforeCart.focus();
  }
}

function addProduct(id, chosenSize = null) {
  const product = products.find((p) => p.id === id);
  if (!product) return;
  const size =
    chosenSize && product.sizes.includes(Number(chosenSize))
      ? Number(chosenSize)
      : product.sizes.includes(42)
        ? 42
        : product.sizes[0];
  const existing = cart.find((i) => i.productId === id && i.size === size);
  if (existing) existing.quantity++;
  else cart.push({ productId: id, size, quantity: 1 });
  updateCart();
  showToast(`${product.name} added · EU ${size}`);
  openCart();
}

function renderModalSizes() {
  if (!activeModalProduct) return;
  $("#productSizePicker").innerHTML = activeModalProduct.sizes
    .map(
      (s) =>
        `<button type="button" class="size-chip${s === activeModalSize ? " active" : ""}" data-modal-size="${s}">EU ${s}</button>`,
    )
    .join("");
}

function openProductModal(id) {
  const product = products.find((p) => p.id === id);
  if (!product) return;
  activeModalProduct = product;
  activeModalSize = product.sizes.includes(42) ? 42 : product.sizes[0];
  $("#productModalCategory").textContent =
    `${product.category.toUpperCase()} / ${product.tag.toUpperCase()}`;
  $("#productModalTitle").textContent = product.name;
  $("#productModalVisual").innerHTML = shoeArt(product.art);
  $("#productModalColor").textContent = product.color;
  $("#productModalRating").textContent = `★ ${product.rating.toFixed(1)}`;
  $("#productModalPrice").textContent = `$${money(product.price)}`;
  $("#productModalDesc").textContent = product.description;
  renderModalSizes();
  $("#productModal").showModal();
}

function setupDialogLightDismissFallbacks() {
  if ("closedBy" in HTMLDialogElement.prototype) return;
  const outside = (e, dialog) => {
    const r = dialog.getBoundingClientRect();
    return (
      e.clientX < r.left ||
      e.clientX > r.right ||
      e.clientY < r.top ||
      e.clientY > r.bottom
    );
  };
  for (const dialog of document.querySelectorAll('dialog[closedby="any"]')) {
    let pressedOutside = false;
    dialog.addEventListener("pointerdown", (e) => {
      pressedOutside = outside(e, dialog);
    });
    dialog.addEventListener("pointerup", (e) => {
      if (pressedOutside && outside(e, dialog)) dialog.close();
    });
  }
}

function applyTheme(isDark, persist = true) {
  document.documentElement.classList.toggle("dark", isDark);
  const cs = document.querySelector('meta[name="color-scheme"]');
  const tc = document.querySelector('meta[name="theme-color"]');
  if (cs) cs.content = isDark ? "dark" : "light";
  if (tc) tc.content = isDark ? "#1d1d1b" : "#f3f0e9";
  $("#themeToggle").setAttribute("aria-pressed", String(isDark));
  if (persist) storageSet("sole-theme", isDark ? "dark" : "light");
}

$("#productGrid").addEventListener("click", (e) => {
  const add = e.target.closest("[data-add]");
  if (add) {
    e.stopPropagation();
    addProduct(add.dataset.add);
    return;
  }
  const card = e.target.closest("[data-product]");
  if (card) openProductModal(card.dataset.product);
});

$("#productGrid").addEventListener("keydown", (e) => {
  if (
    (e.key === "Enter" || e.key === " ") &&
    e.target.matches("[data-product]")
  ) {
    e.preventDefault();
    openProductModal(e.target.dataset.product);
  }
});

$("#productSizePicker").addEventListener("click", (e) => {
  const btn = e.target.closest("[data-modal-size]");
  if (!btn) return;
  activeModalSize = Number(btn.dataset.modalSize);
  renderModalSizes();
});

$("#productModalAdd").addEventListener("click", () => {
  if (!activeModalProduct) return;
  const id = activeModalProduct.id;
  const size = activeModalSize;
  $("#productModal").close();
  addProduct(id, size);
});

$("#productModalClose").addEventListener("click", () => {
  $("#productModal").close();
});

$("#filters").addEventListener("click", (e) => {
  const btn = e.target.closest("[data-category]");
  if (!btn) return;
  activeCategory = btn.dataset.category;
  document
    .querySelectorAll(".filter")
    .forEach((b) => b.classList.toggle("active", b === btn));
  renderProducts();
});

$("#sortSelect").addEventListener("change", renderProducts);
$("#cartOpen").addEventListener("click", openCart);
$("#cartClose").addEventListener("click", () => closeCart());
$("#overlay").addEventListener("click", () => closeCart());

$("#cartItems").addEventListener("click", (e) => {
  const btn = e.target.closest("[data-qty]");
  if (!btn) return;
  const [productId, size, delta] = btn.dataset.qty.split("|");
  const item = cart.find(
    (i) => i.productId === productId && i.size === Number(size),
  );
  if (item) {
    item.quantity += Number(delta);
    if (item.quantity <= 0) cart = cart.filter((i) => i !== item);
    updateCart();
  }
});

$("#cartItems").addEventListener("change", (e) => {
  const select = e.target.closest("[data-size-for]");
  if (!select) return;
  const [productId, oldSize] = select.dataset.sizeFor.split("|");
  const nextSize = Number(select.value);
  const current = cart.find(
    (i) => i.productId === productId && i.size === Number(oldSize),
  );
  if (!current || current.size === nextSize) return;
  const duplicate = cart.find(
    (i) => i.productId === productId && i.size === nextSize,
  );
  if (duplicate) {
    duplicate.quantity += current.quantity;
    cart = cart.filter((i) => i !== current);
  } else {
    current.size = nextSize;
  }
  updateCart();
});

$("#checkoutOpen").addEventListener("click", () => {
  if (!cart.length) {
    showToast("Your bag is empty.");
    return;
  }
  closeCart({ restoreFocus: false });
  const status = $("#checkoutStatus");
  status.textContent = "";
  status.classList.remove("error");
  updateCheckoutTotal();
  $("#checkoutModal").showModal();
});

$("#checkoutClose").addEventListener("click", () => {
  $("#checkoutModal").close();
});

$("#shippingMethodSelect").addEventListener("change", updateCheckoutTotal);

$("#checkoutForm").addEventListener("submit", async (e) => {
  e.preventDefault();
  const formEl = e.currentTarget;
  const form = new FormData(formEl);
  const status = $("#checkoutStatus");
  const submitBtn = $("#checkoutSubmit");
  status.classList.remove("error");
  status.textContent = "Submitting your test order…";
  submitBtn.disabled = true;

  const payload = {
    customer: {
      name: String(form.get("name") || "").trim(),
      email: String(form.get("email") || "").trim(),
      phone: String(form.get("phone") || "").trim(),
      address: String(form.get("address") || "").trim(),
    },
    items: cart,
    shippingMethod: form.get("shippingMethod"),
    paymentMethod: form.get("paymentMethod"),
  };

  try {
    const result = await api("/api/orders", {
      method: "POST",
      body: JSON.stringify(payload),
    });
    status.textContent = `Order ${result.order.id} received. Total: $${money(result.order.total)}. Our demo API saved it locally.`;
    cart = [];
    updateCart();
    formEl.reset();
    updateCheckoutTotal();
    showToast("Demo order received successfully.");
  } catch (err) {
    status.classList.add("error");
    status.textContent = err.message;
  } finally {
    submitBtn.disabled = false;
  }
});

$("#newsletterForm").addEventListener("submit", async (e) => {
  e.preventDefault();
  const formEl = e.currentTarget;
  const email = $("#newsletterEmail").value.trim();
  const status = $("#newsletterStatus");
  status.classList.remove("error");
  try {
    const result = await api("/api/newsletter", {
      method: "POST",
      body: JSON.stringify({ email }),
    });
    status.textContent = result.message;
    formEl.reset();
  } catch (err) {
    status.classList.add("error");
    status.textContent = err.message;
  }
});

$("#themeToggle").addEventListener("click", () => {
  const nextDark = !document.documentElement.classList.contains("dark");
  applyTheme(nextDark, true);
});

window.addEventListener("storage", (e) => {
  if (e.key === "sole-theme") {
    applyTheme(e.newValue === "dark", false);
  }
  if (e.key === "veran-cart-v1") {
    cart = loadSavedCart();
    pruneCart();
    updateCart();
  }
});

applyTheme(document.documentElement.classList.contains("dark"), false);
setupDialogLightDismissFallbacks();

$("#menuToggle").addEventListener("click", () => {
  const nav = $("#mainNav");
  const open = nav.classList.toggle("open");
  $("#menuToggle").setAttribute("aria-expanded", String(open));
});

$("#mainNav").addEventListener("click", (e) => {
  if (e.target.closest("a")) {
    $("#mainNav").classList.remove("open");
    $("#menuToggle").setAttribute("aria-expanded", "false");
  }
});

document.addEventListener("keydown", (e) => {
  if (e.key === "Escape") {
    if ($("#cartDrawer").classList.contains("show")) closeCart();
    if ($("#mainNav").classList.contains("open")) {
      $("#mainNav").classList.remove("open");
      $("#menuToggle").setAttribute("aria-expanded", "false");
    }
  }
});

(async function init() {
  const candidates = [];
  if (window.location.protocol !== "file:") candidates.push("");
  if (window.location.origin !== "http://localhost:3000") {
    candidates.push("http://localhost:3000");
  }

  for (const base of candidates) {
    try {
      products = await fetchJson(`${base}/api/products`);
      apiBase = base;
      isOfflinePreview = false;
      break;
    } catch {
      // Try next API origin
    }
  }

  if (!products.length) {
    products = [...FALLBACK_PRODUCTS];
    isOfflinePreview = true;
  }

  pruneCart();
  renderProducts();
  updateCart();
})();
