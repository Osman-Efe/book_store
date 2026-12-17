# Kitap Dünyası — Online Bookstore

A responsive full-stack online bookstore web application built with **HTML**, **Tailwind CSS**, **Vanilla JavaScript**, **Node.js (Express 5)**, **PostgreSQL**, and **iyzico Sandbox** payment integration.

Designed to work seamlessly in **both full-stack mode** (backed by PostgreSQL + Express + iyzico) and **100% offline/static mode** (opening `HTML/main_page.html` directly via `file://` with locally compiled CSS, automatic fallback catalog data, and an offline demo checkout).

---

## Features

- **Storefront & Catalog (`HTML/main_page.html`, `HTML/categories.html`)**
  - Featured categories grid and interactive bestseller carousel on the home page.
  - Hierarchical category sidebar with deduplicated recursive book counts (desktop vertical inner scroll and mobile horizontal scroll with navigation arrows).
  - Live search by book title or author, bestseller toggle filter, and sorting (A–Z, Price Low–High, Price High–Low, Highest Discount).
  - Book detail modal with cover preview, author, publisher, page count, publication year, stock info, summary, and quantity selector.
- **Shopping Cart & Dynamic Shipping Logic**
  - Persistent cart stored in `localStorage` with quantity steppers across book cards, detail modals, and the cart modal.
  - Automatic **free shipping at 250₺**: orders under 250₺ incur a **50₺** shipping fee with a live progress banner showing the remaining amount needed for free shipping; orders at or above 250₺ display the shipping fee neutralized by a `-50₺` discount line.
- **Checkout & Payment Integration**
  - **Full-Stack Mode:** Integrates with **iyzico Sandbox Checkout Form** (`/api/payment/init` & `/api/payment/callback`), validates prices server-side against PostgreSQL, upserts customer records, saves `orders` & `order_items`, and decrements `books.stock` inside a database transaction upon payment confirmation.
  - **Offline / Static Mode:** Automatically falls back to a built-in **Demo Card Modal** when opened without a server, displaying a full order summary modal without requiring backend connectivity.
- **Performance & Offline Readiness**
  - Locally compiled `CSS/tailwind.css` (zero external CDN dependency).
  - Lazy-loaded `JS/checkout.js` and `JS/fallback-data.js` (loaded only when needed).
  - Native `zlib` gzip compression for JSON API responses and static asset caching with ETag support.

---

## Tech Stack

| Layer | Technologies |
| --- | --- |
| **Frontend** | HTML5, Tailwind CSS (local build), Custom CSS, Vanilla JavaScript (ES6+) |
| **Backend** | Node.js, Express 5 (`express`), `dotenv`, `zlib` |
| **Database** | PostgreSQL (`pg`) |
| **Payments** | iyzico Sandbox (`iyzipay`) + Offline Demo Checkout |

---

## Project Structure

```text
book_store/
├── HTML/
│   ├── main_page.html        # Home page (hero banner, featured categories, bestsellers)
│   └── categories.html       # Full catalog, category sidebar, search, filters & sorting
├── CSS/
│   ├── tailwind.css          # Locally compiled Tailwind CSS
│   ├── main_page.css         # Custom styles for main_page.html
│   └── categories.css        # Custom styles for categories.html
├── JS/
│   ├── api.js                # API client with automatic offline fallback loader
│   ├── store-ui.js           # Shared cart, shipping logic, modals & card renderer
│   ├── main_page.js          # Home page logic and bestseller carousel
│   ├── categories.js         # Category filtering, promo slider, search & sorting
│   ├── checkout.js           # Lazy-loaded delivery form, iyzico redirect & demo checkout
│   └── fallback-data.js      # Offline catalog snapshot (17 categories, 64 books)
├── image/                    # Book covers and SVG favicon (image/icons/favicon.svg)
├── server.js                 # Express API server & iyzico Sandbox endpoints
├── db.js                     # PostgreSQL connection pool
├── export-fallback.js        # Utility script to regenerate JS/fallback-data.js from API
├── package.json
└── .gitignore
```

---

## Getting Started

### Option 1: Quick Offline Preview (No Server Required)

You can preview the entire storefront directly in your browser without setting up Node.js or PostgreSQL:

1. Clone the repository:
   ```bash
   git clone https://github.com/<your-username>/<your-repo-name>.git
   cd <your-repo-name>
   ```
2. Open `HTML/main_page.html` in any modern web browser.

In this mode, the app automatically loads the catalog from `JS/fallback-data.js` and switches checkout to the offline Demo Card flow.

---

### Option 2: Full-Stack Setup (Node.js + PostgreSQL + iyzico Sandbox)

#### Prerequisites

- [Node.js](https://nodejs.org/) (v18+ recommended)
- [PostgreSQL](https://www.postgresql.org/)
- An [iyzico Sandbox](https://sandbox-merchant.iyzipay.com/) account for test API keys (optional if only testing catalog browsing)

#### 1. Install Dependencies

```bash
npm install
```

#### 2. Configure Environment Variables

Create a `.env` file in the project root (excluded from Git via `.gitignore`):

```env
PORT=3000

DB_HOST=localhost
DB_PORT=5432
DB_USER=postgres
DB_PASSWORD=your_postgres_password
DB_NAME=your_database_name

IYZICO_API_KEY=your_iyzico_sandbox_api_key
IYZICO_SECRET_KEY=your_iyzico_sandbox_secret_key
IYZICO_URI=https://sandbox-api.iyzipay.com
```

#### 3. Database Tables

The server expects a PostgreSQL database containing the following relational tables:

- `publishers` (`id`, `name`, `city`)
- `authors` (`id`, `name`)
- `categories` (`id`, `name`, `slug`, `parent_id`)
- `books` (`id`, `title`, `price`, `discount_percent`, `cover_url`, `pages`, `year`, `summary`, `stock`, `is_bestseller`, `publisher_id`)
- `book_authors` (`book_id`, `author_id`)
- `book_categories` (`book_id`, `category_id`)
- `customers` (`id`, `name`, `email` UNIQUE, `phone`, `address`)
- `orders` (`id`, `customer_id`, `status` [`waiting` | `paid` | `cancel`], `payment_method`, `card_last4`, `created_at`)
- `order_items` (`id`, `order_id`, `book_id`, `quantity`, `unit_price`)

#### 4. Start the Server

```bash
npm start
```

Open [http://localhost:3000](http://localhost:3000) in your browser (redirects automatically to `/HTML/main_page.html`).

#### 5. Regenerate Offline Fallback Data (Optional)

Whenever you update books or categories in PostgreSQL, you can refresh `JS/fallback-data.js` while the server is running:

```bash
node export-fallback.js
```

---

## API Endpoints

| Method | Endpoint | Description |
| --- | --- | --- |
| `GET` | `/api/categories` | Returns all categories with recursive distinct book counts |
| `GET` | `/api/books` | Lists books with optional query params: `kategori`, `q`, `sort` (`ad`, `fiyat-artan`, `fiyat-azalan`, `indirim`), `bestseller`, `limit`, `offset` |
| `GET` | `/api/books/:id` | Returns detailed information for a single book |
| `POST` | `/api/payment/init` | Validates cart prices from DB, creates a `waiting` order, and initializes an iyzico Checkout Form |
| `POST` | `/api/payment/callback` | Verifies iyzico payment result, marks order as `paid` (or `cancel`), decrements book stock, and redirects back to the storefront |

---

## License

This project is licensed under the **ISC** License.
