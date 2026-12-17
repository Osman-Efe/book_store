// =========================================================
// 1. PROMO SLIDER
// =========================================================
const slidesWrapper = document.getElementById("slidesWrapper");
const sliderDots = document.querySelectorAll("#sliderDots .dot");
const sliderPrev = document.getElementById("sliderPrev");
const sliderNext = document.getElementById("sliderNext");
const promoSlider = document.querySelector(".promo-slider");

let currentSlide = 0;
const totalSlides = sliderDots.length;
let sliderTimer = null;

function goToSlide(index) {
  if (!slidesWrapper || totalSlides === 0) return;
  currentSlide = (index + totalSlides) % totalSlides;
  slidesWrapper.style.transform = `translateX(-${currentSlide * 100}%)`;

  sliderDots.forEach((dot, i) => {
    const isActive = i === currentSlide;
    dot.classList.toggle("active", isActive);
    dot.setAttribute("aria-selected", String(isActive));
  });
}

function startSliderAutoplay() {
  stopSliderAutoplay();
  if (totalSlides > 1) {
    sliderTimer = setInterval(() => goToSlide(currentSlide + 1), 5000);
  }
}

function stopSliderAutoplay() {
  if (sliderTimer) {
    clearInterval(sliderTimer);
    sliderTimer = null;
  }
}

if (sliderPrev) {
  sliderPrev.addEventListener("click", () => {
    goToSlide(currentSlide - 1);
    startSliderAutoplay();
  });
}

if (sliderNext) {
  sliderNext.addEventListener("click", () => {
    goToSlide(currentSlide + 1);
    startSliderAutoplay();
  });
}

sliderDots.forEach((dot) => {
  dot.addEventListener("click", () => {
    goToSlide(Number(dot.dataset.index));
    startSliderAutoplay();
  });
});

if (promoSlider) {
  promoSlider.addEventListener("mouseenter", stopSliderAutoplay);
  promoSlider.addEventListener("mouseleave", startSliderAutoplay);
  startSliderAutoplay();
}

// =========================================================
// 2. KATEGORİLER VE KİTAP FİLTRELEME
// =========================================================
const categoryListEl = document.getElementById("category-list");
const catScrollPrevBtn = document.getElementById("catScrollPrev");
const catScrollNextBtn = document.getElementById("catScrollNext");
const booksGridEl = document.getElementById("books-grid");

if (categoryListEl) {
  if (catScrollPrevBtn) {
    catScrollPrevBtn.addEventListener("click", () => {
      categoryListEl.scrollBy({ left: -240, behavior: "smooth" });
    });
  }
  if (catScrollNextBtn) {
    catScrollNextBtn.addEventListener("click", () => {
      categoryListEl.scrollBy({ left: 240, behavior: "smooth" });
    });
  }
  categoryListEl.addEventListener(
    "wheel",
    (e) => {
      const isHorizontal = getComputedStyle(categoryListEl).flexDirection === "row";
      if (!isHorizontal || categoryListEl.scrollWidth <= categoryListEl.clientWidth) return;
      if (Math.abs(e.deltaY) > Math.abs(e.deltaX)) {
        e.preventDefault();
        categoryListEl.scrollLeft += e.deltaY;
      }
    },
    { passive: false },
  );
}
const activeCategoryTitleEl = document.getElementById("active-category-title");
const resultsCountEl = document.getElementById("results-count");
const searchInputEl = document.getElementById("search-input");
const sortSelectEl = document.getElementById("sort-select");
const bestsellerFilterBtn = document.getElementById("bestseller-filter");

const state = {
  category: decodeURIComponent(window.location.hash.replace(/^#/, "")) || "",
  q: "",
  sort: "name",
  bestseller: false,
};

let allCategories = [];

function renderCategories(catData, allBooks) {
  if (!categoryListEl) return;
  categoryListEl.innerHTML = "";

  const createCategoryItem = ({ slug, name, count, depth = 0 }) => {
    const li = document.createElement("li");
    li.className = "shrink-0 lg:shrink lg:border-b lg:border-slate-100 lg:last:border-b-0";

    const depthClasses =
      depth === 0
        ? "font-semibold text-navy lg:px-2.5 lg:hover:pl-3.5"
        : depth === 1
          ? "text-[13.5px] text-slate-600 lg:pl-6 lg:hover:pl-7"
          : "text-[13px] text-slate-500 lg:pl-9 lg:hover:pl-10";

    const a = document.createElement("a");
    a.href = slug ? `#${slug}` : "#tumu";
    a.dataset.category = slug;
    a.className = `cat-link flex items-center justify-between gap-2 px-3 py-2 lg:py-2.5 rounded-full lg:rounded-md border border-slate-200 lg:border-0 lg:border-l-[3px] lg:border-l-transparent bg-slate-50 lg:bg-transparent no-underline text-sm transition-all hover:bg-slate-50 hover:text-accent-dark ${depthClasses}`;
    if (state.category === slug) a.classList.add("active");

    const nameSpan = document.createElement("span");
    nameSpan.className = "truncate";
    nameSpan.textContent = name;

    const countSpan = document.createElement("span");
    countSpan.className = "cat-count shrink-0 text-xs font-semibold text-slate-500 bg-slate-200/70 px-2 py-0.5 rounded-full";
    countSpan.textContent = String(count);

    a.append(nameSpan, countSpan);
    a.addEventListener("click", (e) => {
      e.preventDefault();
      state.category = slug;
      if (slug) {
        history.replaceState(null, "", `#${slug}`);
      } else {
        history.replaceState(null, "", window.location.pathname);
      }
      updateActiveCategoryUI();
      loadAndRenderBooks();
    });

    li.appendChild(a);
    return li;
  };

  categoryListEl.appendChild(
    createCategoryItem({ slug: "", name: "Tüm Kitaplar", count: allBooks.length, depth: 0 }),
  );

  const appendBranch = (parentId, depth) => {
    const branch = catData.filter((c) => c.parent_id === parentId);
    branch.forEach((cat) => {
      categoryListEl.appendChild(
        createCategoryItem({
          slug: cat.slug,
          name: cat.name,
          count: window.StoreUI.getUniqueBookCountForCategory(cat.id, catData, allBooks),
          depth,
        }),
      );
      appendBranch(cat.id, depth + 1);
    });
  };

  appendBranch(null, 0);
  updateActiveCategoryUI();
}

function updateActiveCategoryUI() {
  if (categoryListEl) {
    categoryListEl.querySelectorAll("a[data-category]").forEach((link) => {
      link.classList.toggle("active", link.dataset.category === state.category);
    });
  }

  if (activeCategoryTitleEl) {
    if (!state.category) {
      activeCategoryTitleEl.textContent = "Tüm Kitaplar";
    } else {
      const match = allCategories.find((c) => c.slug === state.category);
      activeCategoryTitleEl.textContent = match ? match.name : "Tüm Kitaplar";
    }
  }
}

function renderEmptyState() {
  if (!booksGridEl) return;
  booksGridEl.innerHTML = `
    <div class="col-span-full bg-white border border-dashed border-slate-300 rounded-[10px] py-12 px-6 text-center text-slate-500">
      <h3 class="m-0 mb-2 text-lg font-bold text-navy">Aradığınız kriterlere uygun kitap bulunamadı</h3>
      <p class="m-0 mb-4">Farklı bir kategori seçebilir veya arama filtrelerini temizleyebilirsiniz.</p>
      <button type="button" class="border-0 rounded-lg px-5 py-2.5 bg-accent hover:bg-accent-dark text-white font-semibold text-sm cursor-pointer transition-colors" id="reset-filters-btn">Filtreleri Temizle</button>
    </div>
  `;

  const resetBtn = document.getElementById("reset-filters-btn");
  if (resetBtn) {
    resetBtn.addEventListener("click", () => {
      state.category = "";
      state.q = "";
      state.bestseller = false;
      if (searchInputEl) searchInputEl.value = "";
      if (bestsellerFilterBtn) bestsellerFilterBtn.setAttribute("aria-pressed", "false");
      history.replaceState(null, "", window.location.pathname);
      updateActiveCategoryUI();
      loadAndRenderBooks();
    });
  }
}

function renderBooksList(books) {
  if (!booksGridEl) return;
  if (resultsCountEl) {
    resultsCountEl.textContent = `${books.length} kitap`;
  }

  booksGridEl.innerHTML = "";
  if (books.length === 0) {
    renderEmptyState();
    return;
  }

  books.forEach((book) => {
    booksGridEl.appendChild(window.StoreUI.createBookCard(book, { layout: "grid" }));
  });
}

async function loadAndRenderBooks() {
  if (!booksGridEl) return;

  try {
    const books = await getBooks({
      category: state.category || undefined,
      q: state.q || undefined,
      sort: state.sort,
      bestseller: state.bestseller || undefined,
    });
    renderBooksList(books);
  } catch (err) {
    console.error("Kitaplar yüklenemedi:", err);
    booksGridEl.innerHTML = `<div class="col-span-full bg-white border border-dashed border-slate-300 rounded-[10px] py-12 px-6 text-center text-slate-500"><p class="m-0">Kitaplar şu an yüklenemedi.</p></div>`;
  }
}

let searchDebounce = null;
if (searchInputEl) {
  searchInputEl.addEventListener("input", () => {
    clearTimeout(searchDebounce);
    searchDebounce = setTimeout(() => {
      state.q = searchInputEl.value.trim();
      loadAndRenderBooks();
    }, 200);
  });
}

if (sortSelectEl) {
  sortSelectEl.addEventListener("change", () => {
    state.sort = sortSelectEl.value;
    loadAndRenderBooks();
  });
}

if (bestsellerFilterBtn) {
  bestsellerFilterBtn.addEventListener("click", () => {
    state.bestseller = !state.bestseller;
    bestsellerFilterBtn.setAttribute("aria-pressed", String(state.bestseller));
    loadAndRenderBooks();
  });
}

async function initCategoriesPage() {
  try {
    const [catData, allBooks] = await Promise.all([categories(), getBooks()]);
    allCategories = catData;

    if (state.category && !allCategories.some((c) => c.slug === state.category)) {
      state.category = "";
    }

    renderCategories(allCategories, allBooks);

    // Filtre yoksa ilk çekilen tüm kitapları doğrudan göster (çift istek atma)
    if (!state.category && !state.q && !state.bestseller && state.sort === "name") {
      renderBooksList(allBooks);
      return;
    }
  } catch (err) {
    console.error("Kategoriler yüklenemedi:", err);
  }

  await loadAndRenderBooks();
}

initCategoriesPage();
