// =========================================================
// 1. CAROUSEL (KAYDIRMA) İŞLEVİ
// =========================================================
const container = document.querySelector(".book-container");
const prevBtn = document.querySelector(".prev-btn");
const nextBtn = document.querySelector(".next-btn");
const scrollAmount = 290;

if (nextBtn && prevBtn && container) {
  nextBtn.addEventListener("click", () => {
    container.scrollBy({ left: scrollAmount, behavior: "smooth" });
  });

  prevBtn.addEventListener("click", () => {
    container.scrollBy({ left: -scrollAmount, behavior: "smooth" });
  });
}

// =========================================================
// 2. KATEGORİLERİ KEŞFET VE EN ÇOK SATANLAR (Tek veri çekimi)
// =========================================================
const homeCategoriesGrid = document.getElementById("home-categories-grid");

function renderHomeCategories(catList, allBooks) {
  if (!homeCategoriesGrid) return;
  homeCategoriesGrid.innerHTML = "";

  catList.forEach((cat) => {
    const count = window.StoreUI.getUniqueBookCountForCategory(cat.id, catList, allBooks);
    const link = document.createElement("a");
    link.className = "group bg-white border border-slate-200 rounded-[10px] px-5 py-[18px] no-underline text-navy flex items-center justify-between gap-3 shadow-sm hover:-translate-y-0.5 hover:border-accent hover:shadow-md transition-all";
    link.href = `categories.html#${encodeURIComponent(cat.slug)}`;

    const textWrap = document.createElement("div");
    const titleSpan = document.createElement("span");
    titleSpan.className = "font-bold text-[15px] block";
    titleSpan.textContent = cat.name;

    const subSpan = document.createElement("span");
    subSpan.className = "text-[13px] text-slate-500";
    subSpan.textContent = `${count} kitap`;

    textWrap.append(titleSpan, subSpan);

    const arrow = document.createElement("span");
    arrow.className = "w-[30px] h-[30px] rounded-full bg-accent-soft text-accent-dark group-hover:bg-accent group-hover:text-white inline-flex items-center justify-center text-lg shrink-0 transition-colors";
    arrow.setAttribute("aria-hidden", "true");
    arrow.textContent = "›";

    link.append(textWrap, arrow);
    homeCategoriesGrid.appendChild(link);
  });
}

function renderBestsellers(allBooks) {
  if (!container) return;
  container.innerHTML = "";

  const bestsellerBooks = allBooks.filter((book) => Boolean(book.is_bestseller));
  if (bestsellerBooks.length === 0) {
    container.innerHTML = "<p>Şu an öne çıkan çok satan kitap bulunmuyor.</p>";
    return;
  }

  bestsellerBooks.forEach((book) => {
    container.appendChild(window.StoreUI.createBookCard(book, { layout: "carousel" }));
  });
}

async function initHomePage() {
  try {
    const [catList, allBooks] = await Promise.all([categories(), getBooks()]);
    renderHomeCategories(catList, allBooks);
    renderBestsellers(allBooks);
  } catch (err) {
    console.error("Ana sayfa verileri yüklenemedi:", err);
    if (container) container.innerHTML = "<p>Kitaplar şu an yüklenemedi.</p>";
  }
}

initHomePage();
