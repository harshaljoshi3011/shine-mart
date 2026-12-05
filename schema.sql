-- Harshal Mart Neon PostgreSQL Schema
-- Note: The backend API (/api/index.js) also auto-creates and seeds these tables on first run!

CREATE TABLE IF NOT EXISTS products (
    id SERIAL PRIMARY KEY,
    name VARCHAR(200) NOT NULL UNIQUE,
    cat VARCHAR(100) NOT NULL DEFAULT 'Other',
    unit VARCHAR(50) NOT NULL DEFAULT 'pc',
    price NUMERIC(10, 2) NOT NULL CHECK (price >= 0),
    gst NUMERIC(5, 2) NOT NULL DEFAULT 0,
    qty INTEGER NOT NULL DEFAULT 0 CHECK (qty >= 0),
    img TEXT,
    updated_at TIMESTAMPTZ DEFAULT NOW()
);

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
);

CREATE TABLE IF NOT EXISTS store_settings (
    key VARCHAR(100) PRIMARY KEY,
    value JSONB NOT NULL,
    updated_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_products_cat ON products(cat);
CREATE INDEX IF NOT EXISTS idx_sales_time ON sales(sale_time DESC);
