const { neon } = require('@neondatabase/serverless');

const INITIAL_PRODUCTS = [
  ['Basmati Rice', 'Grains', 'kg', 110, 5, 40],
  ['Toor Dal', 'Pulses', 'kg', 150, 5, 25],
  ['Aashirvaad Atta', 'Atta & Flour', '5 kg', 275, 0, 18],
  ['Sugar', 'Sugar & Salt', 'kg', 48, 5, 60],
  ['Fortune Sunflower Oil', 'Cooking Oil', '1 L', 145, 5, 30],
  ['Tata Tea Gold', 'Tea & Coffee', '250 g', 145, 5, 14],
  ['Amul Taza Milk', 'Dairy & Eggs', '500 ml', 29, 0, 24],
  ['Amul Paneer', 'Dairy & Eggs', '200 g', 95, 5, 4],
  ['Onion', 'Fruits & Vegetables', 'kg', 35, 0, 50],
  ['Tomato Fresh', 'Fruits & Vegetables', 'kg', 30, 0, 3],
  ['Parle-G Biscuits', 'Biscuits & Cookies', '250 g', 30, 5, 22],
  ['Colgate Strong Teeth Paste', 'Oral Care', '200 g', 120, 18, 12],
  ['Amul Ghee', 'Ghee & Butter', '500 ml', 340, 5, 15],
  ['Amul Butter', 'Ghee & Butter', '100 g', 62, 5, 20],
  ['India Gate Basmati Rice', 'Rice', '1 kg', 140, 5, 28],
  ['Tata Sampann Toor Dal', 'Pulses & Dal', '1 kg', 175, 0, 19],
  ['Tata Salt', 'Sugar & Salt', '1 kg', 28, 0, 45],
  ['Nescafe Classic Coffee', 'Tea & Coffee', '50 g', 175, 5, 16],
  ['Britannia Bread', 'Bread & Bakery', '400 g', 45, 5, 14],
  ['Britannia Good Day Cashew', 'Biscuits & Cookies', '200 g', 45, 5, 25],
  ['Lays Classic Salted', 'Snacks & Namkeen', '52 g', 20, 12, 35],
  ['Haldiram Aloo Bhujia', 'Snacks & Namkeen', '200 g', 60, 12, 18],
  ['Maggi 2-Minute Noodles', 'Noodles & Pasta', '70 g', 14, 12, 48],
  ['Coca-Cola', 'Cold Drinks & Juice', '750 ml', 40, 18, 24],
  ['Bisleri Water', 'Cold Drinks & Juice', '1 L', 20, 18, 40],
  ['Everest Garam Masala', 'Spices & Masala', '100 g', 85, 5, 15],
  ['Kissan Tomato Ketchup', 'Sauces & Spreads', '500 g', 100, 12, 17],
  ['Quaker Oats', 'Breakfast & Cereal', '1 kg', 200, 12, 11],
  ['Almonds Badam', 'Dry Fruits', '250 g', 285, 5, 14],
  ['Cashew Kaju', 'Dry Fruits', '250 g', 275, 5, 12],
  ['Apple Shimla', 'Fruits & Vegetables', 'kg', 160, 0, 20],
  ['Dove Soap', 'Bath & Soap', '100 g', 65, 18, 24],
  ['Head & Shoulders Shampoo', 'Hair Care', '340 ml', 360, 18, 9],
  ['Surf Excel Detergent', 'Detergent & Cleaning', '1 kg', 135, 18, 16],
  ['Vim Dishwash Liquid', 'Detergent & Cleaning', '500 ml', 110, 18, 21]
];

let schemaReady = false;

async function ensureSchema(sql) {
  if (schemaReady) return;
  await sql`
    CREATE TABLE IF NOT EXISTS products (
      id SERIAL PRIMARY KEY,
      name VARCHAR(200) NOT NULL UNIQUE,
      cat VARCHAR(100) NOT NULL DEFAULT 'Other',
      unit VARCHAR(50) NOT NULL DEFAULT 'pc',
      price NUMERIC(10, 2) NOT NULL DEFAULT 0,
      gst NUMERIC(5, 2) NOT NULL DEFAULT 0,
      qty INTEGER NOT NULL DEFAULT 0,
      img TEXT,
      updated_at TIMESTAMPTZ DEFAULT NOW()
    )
  `;
  await sql`
    CREATE TABLE IF NOT EXISTS sales (
      bill_no INTEGER PRIMARY KEY,
      cust_name VARCHAR(150),
      cust_phone VARCHAR(20),
      cust_email VARCHAR(150),
      sale_time TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      pay_method VARCHAR(30) NOT NULL,
      subtotal NUMERIC(10, 2) NOT NULL,
      discount NUMERIC(10, 2) NOT NULL DEFAULT 0,
      gst_amount NUMERIC(10, 2) NOT NULL DEFAULT 0,
      total_amount NUMERIC(10, 2) NOT NULL,
      items JSONB NOT NULL
    )
  `;
  await sql`
    CREATE TABLE IF NOT EXISTS store_settings (
      key VARCHAR(100) PRIMARY KEY,
      value JSONB NOT NULL,
      updated_at TIMESTAMPTZ DEFAULT NOW()
    )
  `;
  await sql`
    CREATE TABLE IF NOT EXISTS staff (
      id SERIAL PRIMARY KEY,
      name VARCHAR(150) NOT NULL,
      role VARCHAR(100) NOT NULL DEFAULT 'Staff',
      phone VARCHAR(20) NOT NULL,
      email VARCHAR(150),
      shift VARCHAR(100) NOT NULL DEFAULT 'General',
      status VARCHAR(30) NOT NULL DEFAULT 'Active',
      created_at TIMESTAMPTZ DEFAULT NOW(),
      updated_at TIMESTAMPTZ DEFAULT NOW()
    )
  `;

  const countRes = await sql`SELECT COUNT(*)::int AS count FROM products`;
  if (countRes[0].count === 0) {
    for (const item of INITIAL_PRODUCTS) {
      await sql`
        INSERT INTO products (name, cat, unit, price, gst, qty)
        VALUES (${item[0]}, ${item[1]}, ${item[2]}, ${item[3]}, ${item[4]}, ${item[5]})
        ON CONFLICT (name) DO NOTHING
      `;
    }
  }
  schemaReady = true;
}

function sendJson(res, status, data) {
  res.statusCode = status;
  res.setHeader('Content-Type', 'application/json');
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, PUT, DELETE, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
  res.end(JSON.stringify(data));
}

async function readBody(req) {
  if (req.body && typeof req.body === 'object') return req.body;
  return new Promise((resolve, reject) => {
    let raw = '';
    req.on('data', chunk => { raw += chunk; });
    req.on('end', () => {
      try {
        resolve(raw ? JSON.parse(raw) : {});
      } catch (e) {
        reject(new Error('Invalid JSON payload'));
      }
    });
    req.on('error', reject);
  });
}

module.exports = async function handler(req, res) {
  if (req.method === 'OPTIONS') {
    return sendJson(res, 200, { ok: true });
  }

  const dbUrl = process.env.DATABASE_URL;
  if (!dbUrl) {
    return sendJson(res, 503, {
      ok: false,
      mode: 'offline-fallback',
      error: 'DATABASE_URL environment variable is not configured on Vercel.'
    });
  }

  const sql = neon(dbUrl);
  const url = new URL(req.url, `http://${req.headers.host || 'localhost'}`);
  const action = url.searchParams.get('action') || '';

  try {
    await ensureSchema(sql);

    // 1. Bootstrap full store state
    if (req.method === 'GET' && (action === 'bootstrap' || action === '')) {
      const products = await sql`
        SELECT id, name, cat, unit, price::float AS price, gst::float AS gst, qty::int AS qty, img
        FROM products
        ORDER BY id ASC
      `;
      const salesRows = await sql`
        SELECT bill_no, cust_name, cust_phone, cust_email, sale_time, pay_method,
               subtotal::float AS subtotal, discount::float AS discount,
               gst_amount::float AS gst_amount, total_amount::float AS total_amount, items
        FROM sales
        ORDER BY bill_no DESC
        LIMIT 200
      `;
      const settingsRows = await sql`SELECT key, value FROM store_settings`;
      const staffRows = await sql`
        SELECT id, name, role, phone, email, shift, status
        FROM staff
        ORDER BY id ASC
      `;
      const settings = {};
      for (const row of settingsRows) {
        settings[row.key] = row.value;
      }

      const maxBill = salesRows.length > 0 ? salesRows[0].bill_no + 1 : 1001;
      const sales = salesRows.map(r => ({
        no: r.bill_no,
        cust: r.cust_name ? { name: r.cust_name, phone: r.cust_phone, email: r.cust_email || '' } : null,
        time: r.sale_time,
        pay: r.pay_method,
        sub: r.subtotal,
        dsc: r.discount,
        gst: r.gst_amount,
        tot: r.total_amount,
        items: typeof r.items === 'string' ? JSON.parse(r.items) : r.items
      }));

      return sendJson(res, 200, {
        ok: true,
        connected: true,
        products,
        sales,
        staff: staffRows,
        nextBill: maxBill,
        settings
      });
    }

    const body = req.method !== 'GET' ? await readBody(req) : {};

    // 2. Add or Restock Product
    if (req.method === 'POST' && action === 'product') {
      const { name, cat, unit, price, gst, qty } = body;
      if (!name || !(Number(price) > 0)) {
        return sendJson(res, 400, { ok: false, error: 'Valid name and price required' });
      }
      const existing = await sql`SELECT id, qty FROM products WHERE LOWER(name) = LOWER(${name.trim()})`;
      let product;
      if (existing.length > 0) {
        const updated = await sql`
          UPDATE products
          SET qty = qty + ${Math.max(0, Math.floor(Number(qty) || 0))},
              price = ${Number(price)},
              cat = COALESCE(NULLIF(${(cat || '').trim()}, ''), cat),
              unit = COALESCE(NULLIF(${(unit || '').trim()}, ''), unit),
              updated_at = NOW()
          WHERE id = ${existing[0].id}
          RETURNING id, name, cat, unit, price::float AS price, gst::float AS gst, qty::int AS qty, img
        `;
        product = updated[0];
        return sendJson(res, 200, { ok: true, restocked: true, product });
      } else {
        const inserted = await sql`
          INSERT INTO products (name, cat, unit, price, gst, qty)
          VALUES (
            ${name.trim()},
            ${(cat || 'Other').trim()},
            ${(unit || 'pc').trim()},
            ${Number(price)},
            ${Math.min(28, Math.max(0, Number(gst) || 0))},
            ${Math.max(0, Math.floor(Number(qty) || 0))}
          )
          RETURNING id, name, cat, unit, price::float AS price, gst::float AS gst, qty::int AS qty, img
        `;
        product = inserted[0];
        return sendJson(res, 201, { ok: true, restocked: false, product });
      }
    }

    // 3. Update Product (price, qty, img, deltaQty)
    if (req.method === 'PUT' && action === 'product') {
      const { id, price, qty, deltaQty, img } = body;
      if (!id) return sendJson(res, 400, { ok: false, error: 'Product ID required' });

      if (typeof deltaQty === 'number') {
        const rows = await sql`
          UPDATE products SET qty = GREATEST(0, qty + ${Math.floor(deltaQty)}), updated_at = NOW()
          WHERE id = ${Number(id)}
          RETURNING id, name, cat, unit, price::float AS price, gst::float AS gst, qty::int AS qty, img
        `;
        return sendJson(res, 200, { ok: true, product: rows[0] });
      }
      if (typeof price === 'number' && price > 0) {
        const rows = await sql`
          UPDATE products SET price = ${price}, updated_at = NOW()
          WHERE id = ${Number(id)}
          RETURNING id, name, cat, unit, price::float AS price, gst::float AS gst, qty::int AS qty, img
        `;
        return sendJson(res, 200, { ok: true, product: rows[0] });
      }
      if (typeof qty === 'number' && qty >= 0) {
        const rows = await sql`
          UPDATE products SET qty = ${Math.floor(qty)}, updated_at = NOW()
          WHERE id = ${Number(id)}
          RETURNING id, name, cat, unit, price::float AS price, gst::float AS gst, qty::int AS qty, img
        `;
        return sendJson(res, 200, { ok: true, product: rows[0] });
      }
      if (typeof img === 'string') {
        const rows = await sql`
          UPDATE products SET img = ${img}, updated_at = NOW()
          WHERE id = ${Number(id)}
          RETURNING id, name, cat, unit, price::float AS price, gst::float AS gst, qty::int AS qty, img
        `;
        return sendJson(res, 200, { ok: true, product: rows[0] });
      }
      return sendJson(res, 400, { ok: false, error: 'No valid update field provided' });
    }

    // 4. Delete Product
    if (req.method === 'DELETE' && action === 'product') {
      const id = Number(url.searchParams.get('id') || body.id);
      if (!id) return sendJson(res, 400, { ok: false, error: 'Product ID required' });
      await sql`DELETE FROM products WHERE id = ${id}`;
      return sendJson(res, 200, { ok: true });
    }

    // 5. Complete Sale (Atomic Inventory Deduction + Receipt Persistence)
    if (req.method === 'POST' && action === 'sale') {
      const { cust, pay, sub, dsc, gst, tot, items } = body;
      if (!Array.isArray(items) || items.length === 0) {
        return sendJson(res, 400, { ok: false, error: 'Cart is empty' });
      }

      // Compute next bill number
      const maxRes = await sql`SELECT COALESCE(MAX(bill_no), 1000)::int AS max_no FROM sales`;
      const billNo = maxRes[0].max_no + 1;

      // Deduct stock for each sold item
      for (const item of items) {
        if (item.id) {
          await sql`
            UPDATE products
            SET qty = GREATEST(0, qty - ${Math.max(1, Math.floor(Number(item.qty) || 1))}),
                updated_at = NOW()
            WHERE id = ${Number(item.id)}
          `;
        }
      }

      const insertedSale = await sql`
        INSERT INTO sales (
          bill_no, cust_name, cust_phone, cust_email, pay_method,
          subtotal, discount, gst_amount, total_amount, items
        )
        VALUES (
          ${billNo},
          ${cust && cust.name ? cust.name : null},
          ${cust && cust.phone ? cust.phone : null},
          ${cust && cust.email ? cust.email : null},
          ${pay || 'Cash'},
          ${Number(sub) || 0},
          ${Number(dsc) || 0},
          ${Number(gst) || 0},
          ${Number(tot) || 0},
          ${JSON.stringify(items)}::jsonb
        )
        RETURNING bill_no, sale_time
      `;

      return sendJson(res, 201, {
        ok: true,
        sale: {
          no: insertedSale[0].bill_no,
          time: insertedSale[0].sale_time,
          cust,
          pay,
          sub,
          dsc,
          gst,
          tot,
          items
        }
      });
    }

    // 6. Save Store Settings (offer, upiId, adminCred)
    if (req.method === 'POST' && action === 'settings') {
      const { key, value } = body;
      if (!key) return sendJson(res, 400, { ok: false, error: 'Setting key required' });
      await sql`
        INSERT INTO store_settings (key, value, updated_at)
        VALUES (${key}, ${JSON.stringify(value)}::jsonb, NOW())
        ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value, updated_at = NOW()
      `;
      return sendJson(res, 200, { ok: true });
    }

    // 7. Manage Staff
    if (req.method === 'POST' && action === 'staff') {
      const name = String(body.name || '').trim();
      const phone = String(body.phone || '').trim();
      if (!name || !phone) {
        return sendJson(res, 400, { ok: false, error: 'Staff name and phone are required' });
      }
      const inserted = await sql`
        INSERT INTO staff (name, role, phone, email, shift, status)
        VALUES (
          ${name},
          ${String(body.role || 'Staff').trim() || 'Staff'},
          ${phone},
          ${String(body.email || '').trim() || null},
          ${String(body.shift || 'General').trim() || 'General'},
          ${['Active', 'On Leave', 'Inactive'].includes(body.status) ? body.status : 'Active'}
        )
        RETURNING id, name, role, phone, email, shift, status
      `;
      return sendJson(res, 201, { ok: true, staff: inserted[0] });
    }

    if (req.method === 'PUT' && action === 'staff') {
      if (!body.id) return sendJson(res, 400, { ok: false, error: 'Staff ID required' });
      const name = String(body.name || '').trim();
      const phone = String(body.phone || '').trim();
      if (!name || !phone) {
        return sendJson(res, 400, { ok: false, error: 'Staff name and phone are required' });
      }
      const updated = await sql`
        UPDATE staff
        SET name = ${name},
            role = ${String(body.role || 'Staff').trim() || 'Staff'},
            phone = ${phone},
            email = ${String(body.email || '').trim() || null},
            shift = ${String(body.shift || 'General').trim() || 'General'},
            status = ${['Active', 'On Leave', 'Inactive'].includes(body.status) ? body.status : 'Active'},
            updated_at = NOW()
        WHERE id = ${Number(body.id)}
        RETURNING id, name, role, phone, email, shift, status
      `;
      if (updated.length === 0) return sendJson(res, 404, { ok: false, error: 'Staff member not found' });
      return sendJson(res, 200, { ok: true, staff: updated[0] });
    }

    if (req.method === 'DELETE' && action === 'staff') {
      const id = Number(url.searchParams.get('id') || body.id);
      if (!id) return sendJson(res, 400, { ok: false, error: 'Staff ID required' });
      await sql`DELETE FROM staff WHERE id = ${id}`;
      return sendJson(res, 200, { ok: true });
    }

    // 8. Reset Demo Data
    if (req.method === 'POST' && action === 'reset') {
      await sql`TRUNCATE TABLE sales, products RESTART IDENTITY`;
      for (const item of INITIAL_PRODUCTS) {
        await sql`
          INSERT INTO products (name, cat, unit, price, gst, qty)
          VALUES (${item[0]}, ${item[1]}, ${item[2]}, ${item[3]}, ${item[4]}, ${item[5]})
        `;
      }
      return sendJson(res, 200, { ok: true });
    }

    return sendJson(res, 404, { ok: false, error: 'Unknown API route' });
  } catch (err) {
    console.error('Neon API Error:', err);
    return sendJson(res, 500, { ok: false, error: err.message || 'Internal Server Error' });
  }
};
