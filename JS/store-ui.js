// Paylaşılan Sepet, Kargo Özeti, Kitap Kartı, Detay Modalı ve Kategori Sayım Yardımcıları
(function () {
  const CART_STORAGE_KEY = "kitap_dunyasi_cart";
  const FREE_SHIPPING_THRESHOLD = 250;
  const SHIPPING_FEE = 50;

  const CLS = {
    qtyBtn: "border-0 bg-transparent text-navy font-bold text-[15px] cursor-pointer inline-flex items-center justify-center hover:bg-navy hover:text-white transition-colors",
    qtyInput: "qty-input border-x border-slate-200 bg-white text-navy font-semibold text-center px-0.5 focus:outline-none",
    cardBase: "bg-white border border-slate-200 rounded-[10px] flex flex-col justify-between relative cursor-pointer shadow-sm hover:-translate-y-1.5 hover:shadow-lg hover:border-slate-300 transition-all duration-200",
    imgBoxBase: "w-full bg-slate-50 rounded-md p-2.5 mb-3.5 flex items-center justify-center overflow-hidden",
    addBtnBase: "add-to-cart-btn flex-1 min-w-0 px-2.5 bg-accent hover:bg-accent-dark active:scale-[0.98] text-white text-[13px] font-semibold whitespace-nowrap border-0 rounded-lg cursor-pointer inline-flex items-center justify-center transition-all",
  };

  let cart = [];
  try {
    const saved = JSON.parse(localStorage.getItem(CART_STORAGE_KEY) || "[]");
    if (Array.isArray(saved)) cart = saved;
  } catch {
    cart = [];
  }

  const $ = (id) => document.getElementById(id);
  const cartCountBadge = $("cart-count");
  const cartOpenBtn = $("cart-open-btn");
  const cartModal = $("cartModal");
  const closeCartModalBtn = $("closeCartModal");
  const cartShippingBanner = $("cart-shipping-banner");
  const cartItemsList = $("cart-items-list");
  const cartBreakdown = $("cart-breakdown");
  const cartTotalPrice = $("cart-total-price");
  const clearCartBtn = $("clear-cart-btn");
  const checkoutBtn = $("checkout-btn");

  const bookModal = $("bookModal");
  const closeBookModalBtn = $("closeBookModal");
  const modalImg = $("modal-img");
  const modalTitle = $("modal-title");
  const modalAuthor = $("modal-author");
  const modalPrice = $("modal-price");
  const modalPages = $("modal-pages");
  const modalPublisher = $("modal-publisher");
  const modalYear = $("modal-year");
  const modalStock = $("modal-stock");
  const modalSummary = $("modal-summary");
  const modalQtyDec = $("modal-qty-dec");
  const modalQtyInput = $("modal-qty-input");
  const modalQtyInc = $("modal-qty-inc");
  const modalAddBtn = $("modal-add-btn");

  let activeModalBook = null;
  let checkoutLoadPromise = null;
  const managedModals = new Set([bookModal, cartModal].filter(Boolean));

  const roundMoney = (val) => Math.round(val * 100) / 100;

  function saveCart() {
    try {
      localStorage.setItem(CART_STORAGE_KEY, JSON.stringify(cart));
    } catch {
      // storage disabled
    }
  }

  function formatPrice(value) {
    const num = Number(value) || 0;
    return Number.isInteger(num) ? `${num}₺` : `${num.toFixed(2)}₺`;
  }

  function parseQuantity(value, fallback = 1) {
    const parsed = parseInt(String(value), 10);
    return Number.isFinite(parsed) && parsed >= 1 ? parsed : fallback;
  }

  function resolveCoverUrl(book) {
    const raw = String(book.cover_url || book.image || book.cover || "").trim();
    if (!raw) return "";
    if (/^https?:\/\//i.test(raw) || raw.startsWith("../")) return raw;
    if (raw.startsWith("/image/")) return `..${raw}`;
    if (raw.startsWith("image/")) return `../${raw}`;
    return `../image/${raw.replace(/^\/+/, "")}`;
  }

  function flashAddedButton(btn, qty = 1) {
    btn.textContent = qty > 1 ? `+${qty} Eklendi!` : "Eklendi!";
    btn.style.backgroundColor = "#27ae60";
    setTimeout(() => {
      btn.textContent = "Sepete Ekle";
      btn.style.backgroundColor = "";
    }, 850);
  }

  function bindQtyStepper(decBtn, input, incBtn) {
    if (!input) return;
    if (decBtn) decBtn.addEventListener("click", () => {
      input.value = String(Math.max(1, parseQuantity(input.value, 1) - 1));
    });
    if (incBtn) incBtn.addEventListener("click", () => {
      input.value = String(parseQuantity(input.value, 1) + 1);
    });
    input.addEventListener("change", () => {
      input.value = String(parseQuantity(input.value, 1));
    });
  }

  function openModal(modal) {
    if (modal) modal.hidden = false;
  }

  function closeModal(modal) {
    if (modal) modal.hidden = true;
  }

  function registerModal(modal) {
    if (modal) managedModals.add(modal);
  }

  function addToCart(book, quantity = 1) {
    const qty = parseQuantity(quantity, 1);
    const price = Number(book.final_price ?? book.price ?? 0);
    const existing = cart.find((item) => item.title === book.title);

    if (existing) {
      existing.quantity += qty;
    } else {
      cart.push({
        title: book.title,
        author: Array.isArray(book.authors) ? book.authors.join(", ") : (book.author || ""),
        price,
        quantity: qty,
      });
    }
    saveCart();
    updateCartUI();
  }

  function updateCartQuantity(title, newQuantity) {
    const item = cart.find((entry) => entry.title === title);
    if (!item) return;
    item.quantity = parseQuantity(newQuantity, 1);
    saveCart();
    updateCartUI();
  }

  function removeFromCart(title) {
    cart = cart.filter((item) => item.title !== title);
    saveCart();
    updateCartUI();
  }

  function clearCart() {
    cart = [];
    saveCart();
    updateCartUI();
  }

  function showCartNotice(message) {
    if (!cartModal) return;
    let notice = cartModal.querySelector("#cart-inline-notice");
    if (!notice) {
      notice = document.createElement("p");
      notice.id = "cart-inline-notice";
      notice.setAttribute("aria-live", "polite");
      notice.className = "mt-2.5 mb-0 text-sm font-medium text-[#e63946] text-center";
      checkoutBtn?.parentElement?.insertAdjacentElement("afterend", notice);
    }
    notice.textContent = message;
  }

  function calculateCartTotals() {
    const totalCount = cart.reduce((sum, item) => sum + item.quantity, 0);
    const subtotal = roundMoney(cart.reduce((sum, item) => sum + item.price * item.quantity, 0));

    if (subtotal <= 0) {
      return { totalCount: 0, subtotal: 0, shippingFee: 0, shippingDiscount: 0, remainingForFree: FREE_SHIPPING_THRESHOLD, isFreeShipping: false, grandTotal: 0 };
    }

    const isFreeShipping = subtotal >= FREE_SHIPPING_THRESHOLD;
    const shippingDiscount = isFreeShipping ? SHIPPING_FEE : 0;
    const remainingForFree = isFreeShipping ? 0 : roundMoney(FREE_SHIPPING_THRESHOLD - subtotal);
    const grandTotal = roundMoney(subtotal + SHIPPING_FEE - shippingDiscount);
    return { totalCount, subtotal, shippingFee: SHIPPING_FEE, shippingDiscount, remainingForFree, isFreeShipping, grandTotal };
  }

  function renderShippingSummary(totals) {
    if (cartShippingBanner) {
      if (totals.subtotal <= 0) {
        cartShippingBanner.className = "mt-3 rounded-lg px-3.5 py-2.5 text-xs font-medium bg-[#f4f6f9] text-slate-600";
        cartShippingBanner.textContent = `250₺ ve üzeri alışverişlerinizde kargo bedava! (250₺ altı siparişlerde kargo ${SHIPPING_FEE}₺)`;
      } else if (totals.isFreeShipping) {
        cartShippingBanner.className = "mt-3 rounded-lg px-3.5 py-2.5 text-xs font-semibold bg-emerald-50 text-emerald-700 border border-emerald-200";
        cartShippingBanner.innerHTML = `
          <div class="flex items-center justify-between gap-2 mb-1.5">
            <span>Tebrikler! 250₺ ve üzeri alışverişlerde kargo bedava.</span>
            <span>%100</span>
          </div>
          <div class="w-full h-1.5 bg-emerald-200 rounded-full overflow-hidden">
            <div class="h-full bg-emerald-500 rounded-full" style="width: 100%"></div>
          </div>`;
      } else {
        const percent = Math.min(100, Math.round((totals.subtotal / FREE_SHIPPING_THRESHOLD) * 100));
        cartShippingBanner.className = "mt-3 rounded-lg px-3.5 py-2.5 text-xs font-semibold bg-accent-soft text-amber-900 border border-amber-200";
        cartShippingBanner.innerHTML = `
          <div class="flex items-center justify-between gap-2 mb-1.5">
            <span>En az <strong>${formatPrice(totals.remainingForFree)}</strong> daha alışveriş yaparsanız kargo bedava!</span>
            <span>%${percent}</span>
          </div>
          <div class="w-full h-1.5 bg-amber-200 rounded-full overflow-hidden">
            <div class="h-full bg-accent rounded-full transition-all duration-300" style="width: ${percent}%"></div>
          </div>`;
      }
    }

    if (cartBreakdown) {
      cartBreakdown.classList.toggle("hidden", totals.subtotal <= 0);
      cartBreakdown.innerHTML = totals.subtotal <= 0
        ? ""
        : `
          <div class="flex justify-between items-center">
            <span>Ara Toplam:</span>
            <span class="font-medium text-slate-800">${formatPrice(totals.subtotal)}</span>
          </div>
          <div class="flex justify-between items-center">
            <span>Kargo Ücreti:</span>
            <span class="font-medium text-slate-800">${formatPrice(totals.shippingFee)}</span>
          </div>
          ${totals.isFreeShipping
            ? `<div class="flex justify-between items-center text-xs text-emerald-700">
                 <span>* 250₺ ve üzeri ücretsiz kargo indirimi:</span>
                 <strong class="font-semibold">-${formatPrice(totals.shippingDiscount)}</strong>
               </div>`
            : ""}`;
    }
  }

  function updateCartUI() {
    const totals = calculateCartTotals();
    if (cartCountBadge) cartCountBadge.textContent = String(totals.totalCount);
    if (cartTotalPrice) cartTotalPrice.textContent = formatPrice(totals.grandTotal);
    renderShippingSummary(totals);
    if (!cartItemsList) return;

    const notice = cartModal?.querySelector("#cart-inline-notice");
    if (notice) notice.textContent = "";
    cartItemsList.innerHTML = "";

    if (cart.length === 0) {
      cartItemsList.innerHTML = `<li class="text-center text-slate-500 py-5">Sepetinizde henüz ürün bulunmuyor.</li>`;
      return;
    }

    cart.forEach((item) => {
      const li = document.createElement("li");
      li.className = "flex justify-between items-center flex-wrap gap-2.5 py-2.5 border-b border-slate-200";
      li.innerHTML = `
        <div class="flex flex-col flex-1 min-w-[160px]">
          <span class="cart-item-title font-semibold text-navy"></span>
          <span class="text-[13px] text-slate-500">${item.quantity} adet × ${formatPrice(item.price)} = ${formatPrice(item.quantity * item.price)}</span>
        </div>
        <div class="inline-flex items-center gap-2 shrink-0">
          <div class="inline-flex items-stretch h-8 border border-slate-200 rounded-lg overflow-hidden bg-slate-100 shrink-0">
            <button type="button" class="cart-dec w-7 ${CLS.qtyBtn}" aria-label="Adedi azalt">−</button>
            <input type="number" class="cart-qty w-10 text-[13px] ${CLS.qtyInput}" min="1" inputmode="numeric" value="${item.quantity}" aria-label="Adet">
            <button type="button" class="cart-inc w-7 ${CLS.qtyBtn}" aria-label="Adedi artır">+</button>
          </div>
          <button type="button" class="cart-remove bg-[#e63946] hover:bg-red-700 text-white border-0 px-2.5 py-1 text-xs font-semibold rounded-md cursor-pointer transition-colors">Sil</button>
        </div>`;

      li.querySelector(".cart-item-title").textContent = item.title;
      li.querySelector(".cart-dec").addEventListener("click", () => updateCartQuantity(item.title, Math.max(1, item.quantity - 1)));
      li.querySelector(".cart-inc").addEventListener("click", () => updateCartQuantity(item.title, item.quantity + 1));
      const qtyInput = li.querySelector(".cart-qty");
      qtyInput.addEventListener("change", () => updateCartQuantity(item.title, parseQuantity(qtyInput.value, item.quantity)));
      li.querySelector(".cart-remove").addEventListener("click", () => removeFromCart(item.title));
      cartItemsList.appendChild(li);
    });
  }

  function openBookDetail(book) {
    activeModalBook = book;
    const authorText = Array.isArray(book.authors) ? book.authors.join(", ") : (book.author || "-");
    if (modalImg) {
      modalImg.src = resolveCoverUrl(book);
      modalImg.alt = book.title || "Kitap Kapağı";
    }
    if (modalTitle) modalTitle.textContent = book.title || "";
    if (modalAuthor) modalAuthor.textContent = authorText;
    if (modalPrice) modalPrice.textContent = formatPrice(book.final_price ?? book.price ?? 0);
    if (modalPages) modalPages.textContent = book.pages ?? "-";
    if (modalPublisher) modalPublisher.textContent = book.publisher ?? "-";
    if (modalYear) modalYear.textContent = book.year ?? book.publication_year ?? "-";
    if (modalStock) modalStock.textContent = book.stock != null ? `${book.stock} adet` : "-";
    if (modalSummary) modalSummary.textContent = book.summary ?? book.description ?? "Özet bilgisi bulunmuyor.";
    if (modalQtyInput) modalQtyInput.value = "1";
    openModal(bookModal);
  }

  function createBookCard(book, { layout = "grid" } = {}) {
    const title = book.title || "";
    const author = Array.isArray(book.authors) ? book.authors.join(", ") : (book.author || "");
    const originalPrice = Number(book.price ?? 0);
    const finalPrice = Number(book.final_price ?? originalPrice);
    const discountPercent = Number(book.discount_percent || 0);
    const isCarousel = layout === "carousel";

    const card = document.createElement("article");
    card.className = `${CLS.cardBase} ${isCarousel ? "flex-none w-[220px] md:w-[250px] snap-start p-[18px]" : "p-4 sm:p-[18px]"}`;
    card.innerHTML = `
      ${book.is_bestseller ? `<span class="absolute top-3 left-3 z-[2] bg-navy-dark text-white px-2 py-1 text-[11.5px] font-semibold rounded-md"><span class="text-[#ffd166] mr-1">★</span>Çok Satan</span>` : ""}
      ${discountPercent > 0 ? `<span class="absolute top-3 right-3 z-[2] bg-[#e63946] text-white px-2 py-1 text-[11.5px] font-bold rounded-md">%${discountPercent} İndirim</span>` : ""}
      <div class="${CLS.imgBoxBase} ${isCarousel ? "h-[240px]" : "h-[190px] sm:h-[240px]"}">
        <img src="${resolveCoverUrl(book)}" alt="${title}" loading="lazy" class="max-w-full max-h-full object-contain">
      </div>
      <div class="flex-1 flex flex-col">
        <h3 class="m-0 mb-1 text-base font-bold text-navy line-clamp-2"></h3>
        <p class="book-author m-0 mb-3 text-[13.5px] text-slate-500"></p>
        <div class="mt-auto flex items-baseline gap-2">
          <span class="text-accent-dark font-bold text-[19px]">${formatPrice(finalPrice)}</span>
          ${discountPercent > 0 ? `<span class="text-slate-400 text-[13.5px] line-through">${formatPrice(originalPrice)}</span>` : ""}
        </div>
      </div>
      <div class="card-purchase-row mt-3.5 flex items-stretch gap-1.5 ${isCarousel ? "h-[38px]" : "flex-col sm:flex-row h-auto sm:h-[38px]"}">
        <div class="inline-flex items-stretch border border-slate-200 rounded-lg overflow-hidden bg-slate-100 shrink-0 ${isCarousel ? "" : "w-full sm:w-auto h-9 sm:h-auto"}" aria-label="Kitap adedi">
          <button type="button" class="qty-dec w-[26px] ${CLS.qtyBtn}" aria-label="Adedi azalt">&minus;</button>
          <input type="number" class="text-[13.5px] ${CLS.qtyInput} ${isCarousel ? "w-[34px]" : "flex-1 sm:flex-none sm:w-[34px]"}" value="1" min="1" inputmode="numeric" aria-label="Adet">
          <button type="button" class="qty-inc w-[26px] ${CLS.qtyBtn}" aria-label="Adedi artır">+</button>
        </div>
        <button type="button" class="${CLS.addBtnBase} ${isCarousel ? "" : "h-[38px] sm:h-auto"}">Sepete Ekle</button>
      </div>`;

    card.querySelector("h3").textContent = title;
    card.querySelector(".book-author").textContent = author;

    const purchaseRow = card.querySelector(".card-purchase-row");
    const qtyInput = card.querySelector(".qty-input");
    const addBtn = card.querySelector(".add-to-cart-btn");

    purchaseRow.addEventListener("click", (e) => e.stopPropagation());
    bindQtyStepper(card.querySelector(".qty-dec"), qtyInput, card.querySelector(".qty-inc"));
    addBtn.addEventListener("click", () => {
      const qty = parseQuantity(qtyInput.value, 1);
      addToCart(book, qty);
      flashAddedButton(addBtn, qty);
      qtyInput.value = "1";
    });

    card.addEventListener("click", () => openBookDetail(book));
    return card;
  }

  function getUniqueBookCountForCategory(catId, catList, booksList) {
    const ids = new Set([catId]);
    let added = true;
    while (added) {
      added = false;
      for (const c of catList) {
        if (c.parent_id && ids.has(c.parent_id) && !ids.has(c.id)) {
          ids.add(c.id);
          added = true;
        }
      }
    }
    return booksList.filter(
      (b) => Array.isArray(b.categories) && b.categories.some((c) => ids.has(typeof c === "object" ? c.id : c)),
    ).length;
  }

  function loadCheckoutModule() {
    if (window.StoreCheckout) return Promise.resolve(window.StoreCheckout);
    if (!checkoutLoadPromise) {
      checkoutLoadPromise = new Promise((resolve, reject) => {
        const script = document.createElement("script");
        script.src = "../JS/checkout.js";
        script.onload = () => (window.StoreCheckout ? resolve(window.StoreCheckout) : reject(new Error("Ödeme modülü başlatılamadı.")));
        script.onerror = () => reject(new Error("Ödeme modülü yüklenemedi."));
        document.head.appendChild(script);
      });
    }
    return checkoutLoadPromise;
  }

  // Olay bağlamaları
  cartOpenBtn?.addEventListener("click", () => {
    updateCartUI();
    openModal(cartModal);
  });
  closeCartModalBtn?.addEventListener("click", () => closeModal(cartModal));
  clearCartBtn?.addEventListener("click", clearCart);
  checkoutBtn?.addEventListener("click", async () => {
    if (cart.length === 0) {
      showCartNotice("Sepetinizde henüz ürün bulunmuyor.");
      return;
    }
    try {
      const checkout = await loadCheckoutModule();
      checkout.openCheckoutFlow();
    } catch (err) {
      showCartNotice(err.message || "Ödeme ekranı açılamadı.");
    }
  });

  bindQtyStepper(modalQtyDec, modalQtyInput, modalQtyInc);
  modalAddBtn?.addEventListener("click", () => {
    if (!activeModalBook) return;
    const qty = parseQuantity(modalQtyInput?.value, 1);
    addToCart(activeModalBook, qty);
    flashAddedButton(modalAddBtn, qty);
    if (modalQtyInput) modalQtyInput.value = "1";
  });
  closeBookModalBtn?.addEventListener("click", () => closeModal(bookModal));

  window.addEventListener("click", (e) => {
    managedModals.forEach((m) => {
      if (e.target === m) closeModal(m);
    });
  });
  window.addEventListener("keydown", (e) => {
    if (e.key === "Escape") managedModals.forEach((m) => closeModal(m));
  });

  window.StoreUI = {
    formatPrice,
    parseQuantity,
    resolveCoverUrl,
    addToCart,
    updateCartQuantity,
    removeFromCart,
    clearCart,
    getCart: () => cart.slice(),
    calculateCartTotals,
    updateCartUI,
    openBookDetail,
    createBookCard,
    getUniqueBookCountForCategory,
    openModal,
    closeModal,
    registerModal,
    openCartModal: () => { updateCartUI(); openModal(cartModal); },
    closeCartModal: () => closeModal(cartModal),
  };

  updateCartUI();

  // iyzico dönüş parametresi varsa ödeme sonuç penceresi için modülü yükle
  if (new URLSearchParams(window.location.search).has("payment")) {
    loadCheckoutModule().then((checkout) => checkout.checkPaymentCallbackParams()).catch(() => {});
  }
})();
