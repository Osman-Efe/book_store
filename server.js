require('dotenv').config();
const path = require('path');
const zlib = require('zlib');
const express = require('express');
const Iyzipay = require('iyzipay');
const db = require('./db');

const app = express();
app.use(express.json());
app.use(express.urlencoded({ extended: true }));

const STATIC_CACHE = {
  image: '7d',
  CSS: 0,
  JS: 0,
  HTML: 0,
};

for (const folder of ['CSS', 'HTML', 'image', 'JS']) {
  app.use('/' + folder, express.static(path.join(__dirname, folder), {
    maxAge: STATIC_CACHE[folder],
    etag: true,
  }));
}

function getIyzipayClient() {
  const apiKey = (process.env.IYZICO_API_KEY || '').trim();
  const secretKey = (process.env.IYZICO_SECRET_KEY || '').trim();
  const uri = (process.env.IYZICO_URI || 'https://sandbox-api.iyzipay.com').trim();

  if (!apiKey || !secretKey) {
    return null;
  }
  return new Iyzipay({ apiKey, secretKey, uri });
}

function sanitizeReturnPath(raw) {
  const allowed = new Set(['/HTML/main_page.html', '/HTML/categories.html']);
  return allowed.has(raw) ? raw : '/HTML/main_page.html';
}

function normalizePhone(raw) {
  const digits = String(raw || '').replace(/\D/g, '');
  if (digits.length === 10 && digits.startsWith('5')) return `+90${digits}`;
  if (digits.length === 11 && digits.startsWith('05')) return `+9${digits}`;
  if (digits.length === 12 && digits.startsWith('905')) return `+${digits}`;
  return '+905350000000';
}

function getClientIp(req) {
  const forwarded = String(req.headers['x-forwarded-for'] || '').split(',')[0].trim();
  const ip = forwarded || req.socket?.remoteAddress || '127.0.0.1';
  if (ip === '::1' || ip.startsWith('::ffff:')) {
    return ip.replace('::ffff:', '') === '::1' ? '127.0.0.1' : ip.replace('::ffff:', '');
  }
  return /^\d{1,3}(\.\d{1,3}){3}$/.test(ip) ? ip : '127.0.0.1';
}

function sendJson(req, res, payload) {
  const json = JSON.stringify(payload);
  const acceptsGzip = /\bgzip\b/i.test(req.headers['accept-encoding'] || '');

  if (acceptsGzip && Buffer.byteLength(json, 'utf8') >= 1024) {
    zlib.gzip(json, (err, compressed) => {
      if (err) {
        return res.type('application/json').send(json);
      }
      res.set('Content-Encoding', 'gzip');
      res.set('Vary', 'Accept-Encoding');
      res.type('application/json').send(compressed);
    });
    return;
  }

  res.type('application/json').send(json);
}

app.get('/', (req, res) => res.redirect('HTML/main_page.html'));

const SORTS = {
  'ad': 'b.title ASC',
  'fiyat-artan': 'final_price ASC',
  'fiyat-azalan': 'final_price DESC',
  'indirim': 'b.discount_percent DESC',
};

const BOOK_SELECT = `
    SELECT b.id, b.title,
         b.price::float8 AS price,
         b.discount_percent,
         ROUND(b.price * (1 - b.discount_percent / 100.0), 2)::float8 AS final_price,
         b.cover_url, b.pages, b.year, b.summary, b.stock, b.is_bestseller,
         p.name AS publisher,
         COALESCE((SELECT json_agg(a.name ORDER BY a.name)
                     FROM book_authors ba JOIN authors a ON a.id = ba.author_id
                    WHERE ba.book_id = b.id), '[]'::json) AS authors,
         COALESCE((SELECT json_agg(json_build_object('id', c.id, 'name', c.name, 'slug', c.slug) ORDER BY c.name)
                     FROM book_categories bc JOIN categories c ON c.id = bc.category_id
                    WHERE bc.book_id = b.id), '[]'::json) AS categories
    FROM books b
    JOIN publishers p ON p.id = b.publisher_id
`;

app.get('/api/categories', async (req, res) => {
  try {
    const { rows } = await db.query(`
      WITH RECURSIVE cat_tree AS (
        SELECT id AS root_id, id AS desc_id FROM categories
        UNION ALL
        SELECT t.root_id, c.id FROM cat_tree t JOIN categories c ON c.parent_id = t.desc_id
      )
      SELECT c.id, c.name, c.slug, c.parent_id,
          COUNT(DISTINCT bc.book_id)::int AS book_count
        FROM categories c
        LEFT JOIN cat_tree t ON t.root_id = c.id
        LEFT JOIN book_categories bc ON bc.category_id = t.desc_id
      GROUP BY c.id
      ORDER BY c.parent_id NULLS FIRST, c.name`);
    sendJson(req, res, rows);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Kategoriler alınamadı' });
  }
});

app.get('/api/books', async (req, res) => {
  try {
    const { kategori, q, sort, bestseller, limit, offset } = req.query;
    const params = [];
    const where = [];
    let cte = '';

    if (kategori) {
      params.push(String(kategori));
      cte = `WITH RECURSIVE cat_tree AS (
               SELECT id FROM categories WHERE slug = $${params.length}
               UNION ALL
               SELECT c.id FROM categories c JOIN cat_tree t ON c.parent_id = t.id
             )`;
      where.push(`b.id IN (SELECT book_id FROM book_categories
                            WHERE category_id IN (SELECT id FROM cat_tree))`);
    }

    if (q) {
      const like = '%' + String(q).replace(/[\\%_]/g, '\\$&') + '%';
      params.push(like);
      const n = params.length;
      where.push(`(b.title ILIKE $${n} OR EXISTS (
                     SELECT 1 FROM book_authors ba JOIN authors a ON a.id = ba.author_id
                      WHERE ba.book_id = b.id AND a.name ILIKE $${n}))`);
    }

    if (bestseller === 'true') where.push('b.is_bestseller = TRUE');

    let pagination = '';
    const limitNum = Number(limit);
    if (Number.isInteger(limitNum) && limitNum > 0) {
      params.push(Math.min(limitNum, 200));
      pagination += ` LIMIT $${params.length}`;
    }
    const offsetNum = Number(offset);
    if (Number.isInteger(offsetNum) && offsetNum >= 0) {
      params.push(offsetNum);
      pagination += ` OFFSET $${params.length}`;
    }

    const orderBy = SORTS[sort] || 'b.title ASC';
    const sql = `${cte}
      SELECT * FROM (${BOOK_SELECT}
        ${where.length ? 'WHERE ' + where.join(' AND ') : ''}) b
      ORDER BY ${orderBy}, b.id${pagination}`;

    const { rows } = await db.query(sql, params);
    sendJson(req, res, rows);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Kitaplar alınamadı' });
  }
});

app.get('/api/books/:id', async (req, res) => {
  const id = Number(req.params.id);
  if (!Number.isInteger(id) || id <= 0) {
    return res.status(400).json({ error: 'Geçersiz kitap id' });
  }
  try {
    const { rows } = await db.query(`${BOOK_SELECT} WHERE b.id = $1`, [id]);
    if (rows.length === 0) return res.status(404).json({ error: 'Kitap bulunamadı' });
    sendJson(req, res, rows[0]);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Kitap alınamadı' });
  }
});

// =========================================================
// IYZICO SANDBOX CHECKOUT FORM ENDPOINTLERI
// =========================================================
app.post('/api/payment/init', async (req, res) => {
  const iyzipay = getIyzipayClient();
  if (!iyzipay) {
    return res.status(500).json({
      error: '.env dosyasında IYZICO_API_KEY ve IYZICO_SECRET_KEY tanımlı değil.',
    });
  }

  const { items, buyer, returnPath } = req.body || {};
  if (!Array.isArray(items) || items.length === 0) {
    return res.status(400).json({ error: 'Sepetiniz boş.' });
  }

  const name = String(buyer?.name || '').trim();
  const surname = String(buyer?.surname || '').trim();
  const email = String(buyer?.email || '').trim();
  const city = String(buyer?.city || '').trim() || 'Istanbul';
  const address = String(buyer?.address || '').trim();
  const gsmNumber = normalizePhone(buyer?.gsmNumber);

  if (!name || !surname || !email || !address) {
    return res.status(400).json({ error: 'Lütfen ad, soyad, e-posta ve adres alanlarını doldurun.' });
  }

  try {
    // Sepetteki kitapların güncel fiyatlarını veritabanından doğrula
    const titles = [...new Set(items.map((i) => String(i.title || '').trim()).filter(Boolean))];
    const { rows: dbBooks } = await db.query(
      `SELECT b.id, b.title,
              ROUND(b.price * (1 - b.discount_percent / 100.0), 2)::float8 AS final_price,
              COALESCE((SELECT c.name FROM book_categories bc
                          JOIN categories c ON c.id = bc.category_id
                         WHERE bc.book_id = b.id
                         ORDER BY c.id LIMIT 1), 'Kitap') AS category_name
         FROM books b
        WHERE b.title = ANY($1::text[])`,
      [titles],
    );

    const bookByTitle = new Map(dbBooks.map((b) => [b.title, b]));
    // UNIQUE (order_id, book_id) kuralı için aynı kitapları birleştir
    const mergedByBookId = new Map();

    for (const rawItem of items) {
      const title = String(rawItem.title || '').trim();
      const qty = Math.max(1, parseInt(String(rawItem.quantity), 10) || 1);
      const dbBook = bookByTitle.get(title);
      if (!dbBook) continue;

      const unitPrice = Number(dbBook.final_price);
      if (!Number.isFinite(unitPrice) || unitPrice <= 0) continue;

      const existing = mergedByBookId.get(dbBook.id);
      if (existing) {
        existing.quantity += qty;
      } else {
        mergedByBookId.set(dbBook.id, {
          bookId: dbBook.id,
          title: dbBook.title,
          categoryName: dbBook.category_name || 'Kitap',
          unitPrice,
          quantity: qty,
        });
      }
    }

    const orderLines = [...mergedByBookId.values()];
    if (orderLines.length === 0) {
      return res.status(400).json({ error: 'Sepetteki kitaplar doğrulanamadı.' });
    }

    const basketItems = [];
    let totalCents = 0;

    for (const line of orderLines) {
      const lineCents = Math.round(line.unitPrice * 100) * line.quantity;
      totalCents += lineCents;
      basketItems.push({
        id: `BOOK-${line.bookId}`,
        name: line.quantity > 1 ? `${line.title} (${line.quantity} adet)` : line.title,
        category1: line.categoryName,
        itemType: Iyzipay.BASKET_ITEM_TYPE.PHYSICAL,
        price: (lineCents / 100).toFixed(2),
      });
    }

    // 250 TL altı siparişlerde 50 TL kargo ücreti ekle (250 TL ve üzeri ücretsiz)
    const FREE_SHIPPING_THRESHOLD_CENTS = 25000;
    const SHIPPING_FEE_CENTS = 5000;
    if (totalCents < FREE_SHIPPING_THRESHOLD_CENTS) {
      totalCents += SHIPPING_FEE_CENTS;
      basketItems.push({
        id: 'SHIPPING-FEE',
        name: 'Kargo Ücreti',
        category1: 'Kargo',
        itemType: Iyzipay.BASKET_ITEM_TYPE.VIRTUAL,
        price: (SHIPPING_FEE_CENTS / 100).toFixed(2),
      });
    }

    // Müşteri, sipariş ve sipariş kalemlerini PostgreSQL'e kaydet (status = 'waiting')
    const contactName = `${name} ${surname}`.slice(0, 120);
    const fullAddress = `${address}, ${city}`;
    let customerId;
    let orderId;

    const client = await db.pool.connect();
    try {
      await client.query('BEGIN');

      const customerRes = await client.query(
        `INSERT INTO customers (name, email, phone, address)
         VALUES ($1, $2, $3, $4)
         ON CONFLICT (email) DO UPDATE
           SET name = EXCLUDED.name,
               phone = EXCLUDED.phone,
               address = EXCLUDED.address
         RETURNING id`,
        [contactName, email.toLowerCase().slice(0, 160), gsmNumber.slice(0, 30), fullAddress],
      );
      customerId = customerRes.rows[0].id;

      const orderRes = await client.query(
        `INSERT INTO orders (customer_id, status, payment_method)
         VALUES ($1, 'waiting', 'iyzico')
         RETURNING id`,
        [customerId],
      );
      orderId = orderRes.rows[0].id;

      for (const line of orderLines) {
        await client.query(
          `INSERT INTO order_items (order_id, book_id, quantity, unit_price)
           VALUES ($1, $2, $3, $4)`,
          [orderId, line.bookId, line.quantity, line.unitPrice],
        );
      }

      await client.query('COMMIT');
    } catch (dbErr) {
      await client.query('ROLLBACK');
      throw dbErr;
    } finally {
      client.release();
    }

    const totalPriceStr = (totalCents / 100).toFixed(2);
    const conversationId = `ORDER-${orderId}`;
    const safeReturnPath = sanitizeReturnPath(returnPath);
    const baseUrl = `${req.protocol}://${req.get('host')}`;
    const callbackUrl = `${baseUrl}/api/payment/callback?returnPath=${encodeURIComponent(safeReturnPath)}&orderId=${orderId}`;

    const request = {
      locale: Iyzipay.LOCALE.TR,
      conversationId,
      price: totalPriceStr,
      paidPrice: totalPriceStr,
      currency: Iyzipay.CURRENCY.TRY,
      basketId: String(orderId),
      paymentGroup: Iyzipay.PAYMENT_GROUP.PRODUCT,
      callbackUrl,
      enabledInstallments: [1, 2, 3, 6],
      buyer: {
        id: String(customerId),
        name,
        surname,
        gsmNumber,
        email,
        identityNumber: '11111111111',
        registrationAddress: address,
        ip: getClientIp(req),
        city,
        country: 'Turkey',
        zipCode: '34000',
      },
      shippingAddress: {
        contactName,
        city,
        country: 'Turkey',
        address,
        zipCode: '34000',
      },
      billingAddress: {
        contactName,
        city,
        country: 'Turkey',
        address,
        zipCode: '34000',
      },
      basketItems,
    };

    iyzipay.checkoutFormInitialize.create(request, async (err, result) => {
      if (err || !result || result.status !== 'success' || !result.paymentPageUrl) {
        try {
          await db.query(`UPDATE orders SET status = 'cancel' WHERE id = $1 AND status = 'waiting'`, [orderId]);
        } catch (cancelErr) {
          console.error('Sipariş iptal güncelleme hatası:', cancelErr);
        }
        if (err) {
          console.error('iyzico init hatası:', err);
          return res.status(502).json({ error: 'iyzico ödeme servisine bağlanılamadı.' });
        }
        console.error('iyzico init başarısız:', result);
        return res.status(400).json({
          error: result?.errorMessage || 'Ödeme formu başlatılamadı.',
        });
      }
      return res.json({
        status: 'success',
        orderId,
        customerId,
        paymentPageUrl: result.paymentPageUrl,
        token: result.token,
      });
    });
  } catch (err) {
    console.error('Ödeme başlatma hatası:', err);
    res.status(500).json({ error: 'Ödeme başlatılırken sunucu hatası oluştu.' });
  }
});

app.post('/api/payment/callback', (req, res) => {
  const safeReturnPath = sanitizeReturnPath(req.query.returnPath);
  const queryOrderId = Number(req.query.orderId);
  const token = String(req.body?.token || '').trim();
  const iyzipay = getIyzipayClient();

  if (!iyzipay || !token) {
    return res.redirect(`${safeReturnPath}?payment=failed&error=${encodeURIComponent('Geçersiz ödeme yanıtı.')}`);
  }

  iyzipay.checkoutForm.retrieve(
    {
      locale: Iyzipay.LOCALE.TR,
      conversationId: Number.isInteger(queryOrderId) && queryOrderId > 0 ? `ORDER-${queryOrderId}` : `CB-${Date.now()}`,
      token,
    },
    async (err, result) => {
      const basketOrderId = Number(result?.basketId);
      const orderId =
        Number.isInteger(basketOrderId) && basketOrderId > 0
          ? basketOrderId
          : Number.isInteger(queryOrderId) && queryOrderId > 0
            ? queryOrderId
            : null;

      if (err || !result || result.status !== 'success' || result.paymentStatus !== 'SUCCESS') {
        if (orderId) {
          try {
            await db.query(`UPDATE orders SET status = 'cancel' WHERE id = $1 AND status = 'waiting'`, [orderId]);
          } catch (cancelErr) {
            console.error('Callback iptal güncelleme hatası:', cancelErr);
          }
        }
        const msg = result?.errorMessage || 'Ödeme tamamlanamadı veya iptal edildi.';
        console.error('iyzico callback başarısız:', err || result);
        return res.redirect(`${safeReturnPath}?payment=failed&error=${encodeURIComponent(msg)}`);
      }

      const rawLast4 = String(result.lastFourDigits || '').trim();
      const cardLast4 = /^\d{4}$/.test(rawLast4) ? rawLast4 : null;
      const paymentMethod = String(result.cardAssociation || 'iyzico').slice(0, 20);
      let customerId = null;

      if (orderId) {
        const client = await db.pool.connect();
        try {
          await client.query('BEGIN');
          const upd = await client.query(
            `UPDATE orders
                SET status = 'paid',
                    payment_method = $2,
                    card_last4 = $3
              WHERE id = $1 AND status = 'waiting'
              RETURNING id, customer_id`,
            [orderId, paymentMethod, cardLast4],
          );

          if (upd.rows.length > 0) {
            customerId = upd.rows[0].customer_id;
            await client.query(
              `UPDATE books b
                  SET stock = GREATEST(0, b.stock - oi.quantity)
                 FROM order_items oi
                WHERE oi.order_id = $1 AND b.id = oi.book_id`,
              [orderId],
            );
          } else {
            const existing = await client.query(`SELECT customer_id FROM orders WHERE id = $1`, [orderId]);
            if (existing.rows.length > 0) customerId = existing.rows[0].customer_id;
          }

          await client.query('COMMIT');
        } catch (dbErr) {
          await client.query('ROLLBACK');
          console.error('Sipariş onay kayıt hatası:', dbErr);
        } finally {
          client.release();
        }
      }

      const params = new URLSearchParams({
        payment: 'success',
        paymentId: String(result.paymentId || ''),
        paidPrice: String(result.paidPrice || ''),
      });
      if (orderId) params.set('orderId', String(orderId));
      if (customerId) params.set('customerId', String(customerId));
      if (cardLast4) params.set('cardLast4', cardLast4);

      return res.redirect(`${safeReturnPath}?${params.toString()}`);
    },
  );
});

const PORT = Number(process.env.PORT) || 3000;
app.listen(PORT, () => console.log(`Sunucu çalışıyor: http://localhost:${PORT}`));
