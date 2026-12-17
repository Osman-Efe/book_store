// Ödeme Akışı (iyzico Sandbox + Çevrimdışı Demo Kart Modu) — yalnızca gerektiğinde yüklenir
(function () {
  const ui = window.StoreUI;
  if (!ui) return;

  const isLocalFileMode = window.location.protocol === "file:";
  const INPUT_CLS = "w-full h-10 px-3 border border-slate-200 rounded-lg text-sm focus:outline-none focus:border-navy";
  const LABEL_CLS = "block text-xs font-semibold text-navy mb-1";
  const PRIMARY_BTN = "flex-1 border-0 rounded-lg px-4 py-2.5 bg-accent hover:bg-accent-dark text-white font-semibold text-sm cursor-pointer transition-colors";
  const SECONDARY_BTN = "flex-1 border-0 rounded-lg px-4 py-2.5 bg-slate-400 hover:bg-slate-500 text-white font-semibold text-sm cursor-pointer transition-colors";

  let checkoutModal = null;
  let demoCardModal = null;
  let resultModal = null;

  function createModal(id, zClass, labelledBy, innerHtml) {
    const el = document.createElement("div");
    el.id = id;
    el.setAttribute("role", "dialog");
    el.setAttribute("aria-modal", "true");
    if (labelledBy) el.setAttribute("aria-labelledby", labelledBy);
    el.hidden = true;
    el.className = `fixed inset-0 bg-slate-900/65 ${zClass} flex justify-center items-center p-5`;
    el.innerHTML = innerHtml;
    document.body.appendChild(el);
    ui.registerModal(el);
    return el;
  }

  function ensureCheckoutModal() {
    if (checkoutModal) return checkoutModal;

    checkoutModal = createModal(
      "iyzicoCheckoutModal",
      "z-[1010]",
      "checkout-modal-title",
      `
      <div class="bg-white rounded-[14px] p-7 relative shadow-2xl max-h-[90vh] overflow-y-auto text-slate-800 max-w-[520px] w-full">
        <button type="button" id="closeCheckoutModal" aria-label="Ödeme penceresini kapat"
          class="absolute top-3.5 right-4 border-0 bg-transparent text-[28px] leading-none text-slate-400 hover:text-[#e63946] cursor-pointer">&times;</button>
        <div class="flex items-center gap-2 border-b-2 border-slate-200 pb-3 mb-4">
          <h2 id="checkout-modal-title" class="m-0 text-xl font-bold text-navy">Teslimat ve Ödeme</h2>
          <span class="text-[11px] font-bold px-2 py-0.5 rounded-full bg-accent-soft text-accent-dark">${isLocalFileMode ? "Demo Modu" : "iyzico Sandbox"}</span>
        </div>

        <div class="bg-[#f4f6f9] rounded-lg px-4 py-3 mb-4 space-y-1.5 text-sm">
          <div class="flex justify-between items-center">
            <span id="checkout-summary-count" class="text-slate-600 font-medium"></span>
            <span id="checkout-summary-subtotal" class="font-medium text-slate-800"></span>
          </div>
          <div class="flex justify-between items-center text-xs text-slate-600">
            <span>Kargo Ücreti</span>
            <span id="checkout-summary-shipping"></span>
          </div>
          <div id="checkout-summary-discount-row" class="flex justify-between items-center text-xs text-emerald-700 hidden">
            <span>* 250₺ ve üzeri ücretsiz kargo indirimi</span>
            <strong id="checkout-summary-discount"></strong>
          </div>
          <div class="flex justify-between items-center pt-1.5 border-t border-slate-200">
            <span class="font-semibold text-navy">Ödenecek Toplam</span>
            <strong id="checkout-summary-total" class="text-accent-dark text-lg"></strong>
          </div>
        </div>

        <form id="iyzico-checkout-form" class="space-y-3">
          <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label for="buyer-name" class="${LABEL_CLS}">Ad</label>
              <input id="buyer-name" name="name" type="text" required placeholder="Örn: Ali" class="${INPUT_CLS}">
            </div>
            <div>
              <label for="buyer-surname" class="${LABEL_CLS}">Soyad</label>
              <input id="buyer-surname" name="surname" type="text" required placeholder="Örn: Yılmaz" class="${INPUT_CLS}">
            </div>
          </div>

          <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label for="buyer-email" class="${LABEL_CLS}">E-posta</label>
              <input id="buyer-email" name="email" type="email" required placeholder="ornek@eposta.com" class="${INPUT_CLS}">
            </div>
            <div>
              <label for="buyer-phone" class="${LABEL_CLS}">Telefon</label>
              <input id="buyer-phone" name="gsmNumber" type="tel" required placeholder="05350000000" class="${INPUT_CLS}">
            </div>
          </div>

          <div>
            <label for="buyer-city" class="${LABEL_CLS}">Şehir</label>
            <input id="buyer-city" name="city" type="text" required value="Istanbul" class="${INPUT_CLS}">
          </div>

          <div>
            <label for="buyer-address" class="${LABEL_CLS}">Teslimat Adresi</label>
            <textarea id="buyer-address" name="address" rows="2" required placeholder="Mahalle, sokak, kapı no..."
              class="w-full p-3 border border-slate-200 rounded-lg text-sm focus:outline-none focus:border-navy resize-none"></textarea>
          </div>

          <p id="checkout-error-msg" aria-live="polite" class="m-0 text-sm font-medium text-[#e63946] min-h-[20px]"></p>

          <div class="flex gap-2.5 pt-1">
            <button type="button" id="back-to-cart-btn" class="${SECONDARY_BTN}">Sepete Dön</button>
            <button type="submit" id="start-iyzico-btn" class="${PRIMARY_BTN}">iyzico ile Öde</button>
          </div>
        </form>
      </div>
    `,
    );

    checkoutModal.querySelector("#closeCheckoutModal").addEventListener("click", () => ui.closeModal(checkoutModal));
    checkoutModal.querySelector("#back-to-cart-btn").addEventListener("click", () => {
      ui.closeModal(checkoutModal);
      ui.openCartModal();
    });

    const form = checkoutModal.querySelector("#iyzico-checkout-form");
    const errorEl = checkoutModal.querySelector("#checkout-error-msg");
    const submitBtn = checkoutModal.querySelector("#start-iyzico-btn");

    form.addEventListener("submit", async (e) => {
      e.preventDefault();
      const cart = ui.getCart();
      if (cart.length === 0) {
        errorEl.textContent = "Sepetiniz boş.";
        return;
      }

      const buyer = {
        name: form.name.value.trim(),
        surname: form.surname.value.trim(),
        email: form.email.value.trim(),
        gsmNumber: form.gsmNumber.value.trim(),
        city: form.city.value.trim(),
        address: form.address.value.trim(),
      };

      if (isLocalFileMode) {
        openDemoCardFlow(buyer);
        return;
      }

      errorEl.textContent = "";
      submitBtn.disabled = true;
      submitBtn.textContent = "iyzico açılıyor...";

      try {
        const res = await fetch("/api/payment/init", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            items: cart.map((item) => ({ title: item.title, quantity: item.quantity })),
            buyer,
            returnPath: window.location.pathname,
          }),
        });

        const data = await res.json().catch(() => ({}));
        if (!res.ok || !data.paymentPageUrl) {
          const fallbackMsg =
            res.status === 404 || res.status === 405
              ? `Ödeme servisi bulunamadı (HTTP ${res.status}). node server.js sunucusunu yeniden başlatıp http://localhost:3000 üzerinden açın.`
              : `iyzico ödeme sayfası başlatılamadı (HTTP ${res.status}).`;
          throw new Error(data.error || fallbackMsg);
        }

        window.location.href = data.paymentPageUrl;
      } catch (err) {
        errorEl.textContent = err.message || "Sunucuya bağlanılamadı. node server.js çalışıyor mu?";
        submitBtn.disabled = false;
        submitBtn.textContent = "iyzico ile Öde";
      }
    });

    return checkoutModal;
  }

  function ensureDemoCardModal() {
    if (demoCardModal) return demoCardModal;

    demoCardModal = createModal(
      "demoCardModal",
      "z-[1015]",
      "demo-card-title",
      `
      <div class="bg-white rounded-[14px] p-7 relative shadow-2xl max-h-[90vh] overflow-y-auto text-slate-800 max-w-[460px] w-full">
        <button type="button" id="closeDemoCardModal" aria-label="Kart penceresini kapat"
          class="absolute top-3.5 right-4 border-0 bg-transparent text-[28px] leading-none text-slate-400 hover:text-[#e63946] cursor-pointer">&times;</button>

        <div class="flex items-center gap-2 border-b-2 border-slate-200 pb-3 mb-4">
          <h2 id="demo-card-title" class="m-0 text-xl font-bold text-navy">Kart ile Ödeme</h2>
          <span class="text-[11px] font-bold px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-700">Demo Modu</span>
        </div>

        <p class="m-0 mb-3 text-xs text-slate-500 bg-[#f4f6f9] rounded-lg px-3 py-2">
          Sunucu kapalı olduğu için ödeme simüle edilir, gerçek para çekilmez.
          <button type="button" id="fill-demo-card-btn" class="ml-1 underline font-semibold text-accent-dark bg-transparent border-0 p-0 cursor-pointer">Test kartını doldur</button>
        </p>

        <form id="demo-card-form" class="space-y-3">
          <div>
            <label for="demo-card-holder" class="${LABEL_CLS}">Kart Üzerindeki İsim</label>
            <input id="demo-card-holder" type="text" required placeholder="Ad Soyad" class="${INPUT_CLS}">
          </div>
          <div>
            <label for="demo-card-number" class="${LABEL_CLS}">Kart Numarası</label>
            <input id="demo-card-number" type="text" inputmode="numeric" maxlength="19" required placeholder="4543 5900 0000 0006" class="${INPUT_CLS} tracking-wider">
          </div>
          <div class="grid grid-cols-2 gap-3">
            <div>
              <label for="demo-card-expiry" class="${LABEL_CLS}">Son Kullanma (AA/YY)</label>
              <input id="demo-card-expiry" type="text" maxlength="5" required placeholder="12/30" class="${INPUT_CLS}">
            </div>
            <div>
              <label for="demo-card-cvv" class="${LABEL_CLS}">CVV</label>
              <input id="demo-card-cvv" type="text" inputmode="numeric" maxlength="3" required placeholder="123" class="${INPUT_CLS}">
            </div>
          </div>

          <p id="demo-card-error" aria-live="polite" class="m-0 text-xs font-medium text-[#e63946] min-h-[16px]"></p>

          <div class="flex gap-2.5 pt-1">
            <button type="button" id="demo-card-back" class="${SECONDARY_BTN}">Geri Dön</button>
            <button type="submit" id="demo-card-pay" class="${PRIMARY_BTN}">Ödemeyi Onayla</button>
          </div>
        </form>
      </div>
    `,
    );

    const cardNumberInput = demoCardModal.querySelector("#demo-card-number");
    const expiryInput = demoCardModal.querySelector("#demo-card-expiry");
    const cvvInput = demoCardModal.querySelector("#demo-card-cvv");
    const holderInput = demoCardModal.querySelector("#demo-card-holder");
    const errorEl = demoCardModal.querySelector("#demo-card-error");
    const payBtn = demoCardModal.querySelector("#demo-card-pay");

    cardNumberInput.addEventListener("input", () => {
      const digits = cardNumberInput.value.replace(/\D/g, "").slice(0, 16);
      cardNumberInput.value = digits.replace(/(.{4})/g, "$1 ").trim();
    });
    expiryInput.addEventListener("input", () => {
      const digits = expiryInput.value.replace(/\D/g, "").slice(0, 4);
      expiryInput.value = digits.length > 2 ? `${digits.slice(0, 2)}/${digits.slice(2)}` : digits;
    });
    cvvInput.addEventListener("input", () => {
      cvvInput.value = cvvInput.value.replace(/\D/g, "").slice(0, 3);
    });

    demoCardModal.querySelector("#fill-demo-card-btn").addEventListener("click", () => {
      if (!holderInput.value.trim()) holderInput.value = "Ali Yılmaz";
      cardNumberInput.value = "4543 5900 0000 0006";
      expiryInput.value = "12/30";
      cvvInput.value = "123";
      errorEl.textContent = "";
    });

    demoCardModal.querySelector("#closeDemoCardModal").addEventListener("click", () => ui.closeModal(demoCardModal));
    demoCardModal.querySelector("#demo-card-back").addEventListener("click", () => {
      ui.closeModal(demoCardModal);
      ui.openModal(checkoutModal);
    });

    demoCardModal.querySelector("#demo-card-form").addEventListener("submit", (e) => {
      e.preventDefault();
      if (cardNumberInput.value.replace(/\D/g, "").length < 16) {
        errorEl.textContent = "Lütfen 16 haneli bir test kartı numarası girin.";
        return;
      }
      if (!/^(0[1-9]|1[0-2])\/\d{2}$/.test(expiryInput.value.trim())) {
        errorEl.textContent = "Son kullanma tarihini AA/YY formatında girin (ör. 12/30).";
        return;
      }
      if (cvvInput.value.trim().length < 3) {
        errorEl.textContent = "CVV 3 haneli olmalıdır.";
        return;
      }

      errorEl.textContent = "";
      const paidText = ui.formatPrice(ui.calculateCartTotals().grandTotal);
      payBtn.disabled = true;
      payBtn.textContent = "Ödeme onaylanıyor...";

      setTimeout(() => {
        payBtn.disabled = false;
        payBtn.textContent = `Güvenli Öde (${paidText})`;
        ui.closeModal(demoCardModal);
        ui.clearCart();

        showPaymentResultModal({
          success: true,
          title: "Ödemeniz Alındı! (Demo Modu)",
          message: "Siparişiniz demo ödeme ekranı üzerinden başarıyla tamamlandı.",
          details: `Ödenen Tutar: ${paidText} • İşlem No: DEMO-${String(Date.now()).slice(-6)}`,
        });
      }, 600);
    });

    return demoCardModal;
  }

  function openDemoCardFlow(buyer) {
    const modal = ensureDemoCardModal();
    const totals = ui.calculateCartTotals();
    modal.querySelector("#demo-card-holder").value = `${buyer.name} ${buyer.surname}`.trim();
    modal.querySelector("#demo-card-error").textContent = "";
    const payBtn = modal.querySelector("#demo-card-pay");
    payBtn.disabled = false;
    payBtn.textContent = `Güvenli Öde (${ui.formatPrice(totals.grandTotal)})`;

    ui.closeModal(checkoutModal);
    ui.openModal(modal);
  }

  function openCheckoutFlow() {
    const modal = ensureCheckoutModal();
    const totals = ui.calculateCartTotals();

    modal.querySelector("#checkout-summary-count").textContent = `${totals.totalCount} adet kitap`;
    modal.querySelector("#checkout-summary-subtotal").textContent = ui.formatPrice(totals.subtotal);
    modal.querySelector("#checkout-summary-shipping").textContent = ui.formatPrice(totals.shippingFee);

    const discountRow = modal.querySelector("#checkout-summary-discount-row");
    const discountEl = modal.querySelector("#checkout-summary-discount");
    discountRow.classList.toggle("hidden", !totals.isFreeShipping);
    discountEl.textContent = totals.isFreeShipping ? `-${ui.formatPrice(totals.shippingDiscount)}` : "";

    modal.querySelector("#checkout-summary-total").textContent = ui.formatPrice(totals.grandTotal);
    modal.querySelector("#checkout-error-msg").textContent = "";

    ui.closeCartModal();
    ui.openModal(modal);
  }

  function showPaymentResultModal({ success, title, message, details = "" }) {
    if (!resultModal) {
      resultModal = createModal("paymentResultModal", "z-[1020]", null, "");
    }

    const iconBg = success ? "bg-emerald-100 text-emerald-600" : "bg-red-100 text-[#e63946]";
    const iconSvg = success
      ? `<svg class="w-8 h-8" fill="none" stroke="currentColor" stroke-width="2.5" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" d="M5 13l4 4L19 7"/></svg>`
      : `<svg class="w-8 h-8" fill="none" stroke="currentColor" stroke-width="2.5" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" d="M6 18L18 6M6 6l12 12"/></svg>`;

    resultModal.innerHTML = `
      <div class="bg-white rounded-[14px] p-7 relative shadow-2xl max-w-[440px] w-full text-center text-slate-800">
        <div class="w-16 h-16 mx-auto mb-4 rounded-full flex items-center justify-center ${iconBg}">${iconSvg}</div>
        <h2 class="m-0 mb-2 text-xl font-bold text-navy" id="payment-result-title"></h2>
        <p class="m-0 mb-3 text-sm text-slate-600" id="payment-result-message"></p>
        <p class="m-0 mb-5 text-xs font-medium text-slate-500 bg-[#f4f6f9] rounded-lg py-2 px-3 empty:hidden" id="payment-result-details"></p>
        <button type="button" id="payment-result-ok"
          class="w-full border-0 rounded-lg px-5 py-2.5 bg-accent hover:bg-accent-dark text-white font-semibold text-sm cursor-pointer transition-colors"></button>
      </div>
    `;

    resultModal.querySelector("#payment-result-title").textContent = title;
    resultModal.querySelector("#payment-result-message").textContent = message;
    resultModal.querySelector("#payment-result-details").textContent = details;

    const okBtn = resultModal.querySelector("#payment-result-ok");
    okBtn.textContent = success ? "Alışverişe Devam Et" : "Sepete Dön";
    okBtn.addEventListener("click", () => {
      ui.closeModal(resultModal);
      if (!success) ui.openCartModal();
    });

    ui.openModal(resultModal);
  }

  function checkPaymentCallbackParams() {
    const params = new URLSearchParams(window.location.search);
    const paymentStatus = params.get("payment");
    if (!paymentStatus) return;

    const orderId = params.get("orderId");
    const customerId = params.get("customerId");
    const cardLast4 = params.get("cardLast4");
    const paymentId = params.get("paymentId");
    const paidPrice = params.get("paidPrice");
    const errorMessage = params.get("error");
    history.replaceState(null, "", window.location.pathname + window.location.hash);

    if (paymentStatus === "success") {
      ui.clearCart();
      const parts = [];
      if (orderId) parts.push(`Sipariş No: #${orderId}`);
      if (customerId) parts.push(`Müşteri No: #${customerId}`);
      if (paidPrice) parts.push(`Ödenen Tutar: ${ui.formatPrice(paidPrice)}`);
      if (cardLast4) parts.push(`Kart: **** ${cardLast4}`);
      if (paymentId) parts.push(`İşlem No: ${paymentId}`);
      showPaymentResultModal({
        success: true,
        title: "Ödemeniz Alındı!",
        message: "Siparişiniz kaydedildi ve iyzico Sandbox üzerinden başarıyla tamamlandı.",
        details: parts.join(" • "),
      });
    } else if (paymentStatus === "failed") {
      showPaymentResultModal({
        success: false,
        title: "Ödeme Tamamlanamadı",
        message: errorMessage || "Ödeme işlemi iptal edildi veya reddedildi. Sepetiniz korundu.",
      });
    }
  }

  window.StoreCheckout = { openCheckoutFlow, checkPaymentCallbackParams };
})();
