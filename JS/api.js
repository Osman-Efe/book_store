const API_URL = "/api";
let fallbackLoadPromise = null;

function loadFallBack() {
  if (window.FALLBACK_DATA) {
    return Promise.resolve(window.FALLBACK_DATA);
  }
  if (!fallbackLoadPromise) {
    fallbackLoadPromise = new Promise((resolve, reject) => {
      if (typeof document === "undefined") {
        reject(new Error("Yedek veri yüklenemedi."));
        return;
      }
      const script = document.createElement("script");
      script.src = "../JS/fallback-data.js";
      script.onload = () => {
        if (window.FALLBACK_DATA) {
          resolve(window.FALLBACK_DATA);
        } else {
          reject(new Error("Yedek veri bulunamadı."));
        }
      };
      script.onerror = () => reject(new Error("Yedek veri dosyası yüklenemedi."));
      document.head.appendChild(script);
    });
  }
  return fallbackLoadPromise;
}

async function fetchApi(path) {
  if (typeof location !== "undefined" && location.protocol === "file:") {
    throw new Error("Yerel dosya modu (fallback)");
  }
  const res = await fetch(API_URL + path);

  if (res.status == 404) {
    const err = new Error("Bulunamadı.");
    err.notFound = true;
    throw err;
  }
  if (!res.ok) throw new Error("API hatası:" + res.status);
  return res.json();
}

// Kategoriler
async function categories() {
  try {
    return await fetchApi("/categories");
  } catch {
    return (await loadFallBack()).categories;
  }
}

const API_SORT_MAP = {
  name: "ad",
  "price-asc": "fiyat-artan",
  "price-desc": "fiyat-azalan",
  discount: "indirim",
};

// Kitap Listesi
async function getBooks({ category, q, sort, bestseller } = {}) {
  const params = new URLSearchParams();
  if (category) params.set("kategori", category);
  if (q) params.set("q", q);
  if (sort) params.set("sort", API_SORT_MAP[sort] || sort);
  if (bestseller) params.set("bestseller", "true");

  try {
    return await fetchApi("/books?" + params.toString());
  } catch {
    const data = await loadFallBack();
    return filterBooks(data, { category, q, sort, bestseller });
  }
}

// Tek Kitap
async function getBook(id) {
  try {
    return await fetchApi("/books/" + encodeURIComponent(id));
  } catch (err) {
    if (err.notFound) throw err;
    const data = await loadFallBack();
    const book = data.books.find((b) => b.id === Number(id));
    if (!book) {
      const e = new Error("Bulunamadı.");
      e.notFound = true;
      throw e;
    }
    return book;
  }
}

// Yedek verideki filtreleme
function filterBooks(data, { category, q, sort, bestseller }) {
  let books = data.books.slice();
  if (category) {
    const ids = new Set();
    const start = data.categories.find((c) => c.slug == category);
    if (start) {
      ids.add(start.id);
      let added = true;
      while (added) {
        added = false;
        for (const c of data.categories) {
          if (c.parent_id && ids.has(c.parent_id) && !ids.has(c.id)) {
            ids.add(c.id);
            added = true;
          }
        }
      }
    }
    books = books.filter(
      (b) =>
        Array.isArray(b.categories) &&
        b.categories.some((c) => ids.has(typeof c === "object" ? c.id : c)),
    );
  }

  if (q) {
    const wanted = q.toLocaleLowerCase("tr");
    books = books.filter(
      (b) =>
        b.title.toLocaleLowerCase("tr").includes(wanted) ||
        (Array.isArray(b.authors) &&
          b.authors.some((a) => a.toLocaleLowerCase("tr").includes(wanted))),
    );
  }

  if (bestseller) books = books.filter((b) => b.is_bestseller);

  const alignment = {
    name: (a, b) => a.title.localeCompare(b.title, "tr"),
    "price-asc": (a, b) => a.final_price - b.final_price,
    "price-desc": (a, b) => b.final_price - a.final_price,
    discount: (a, b) => b.discount_percent - a.discount_percent,
  };
  return books.sort(alignment[sort] || alignment["name"]);
}
