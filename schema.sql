PRAGMA foreign_keys = ON;

CREATE TABLE IF NOT EXISTS products (
  id TEXT PRIMARY KEY,
  title TEXT NOT NULL,
  uc_amount INTEGER NOT NULL,
  price_rub INTEGER NOT NULL,
  active INTEGER NOT NULL DEFAULT 1
);

CREATE TABLE IF NOT EXISTS orders (
  id TEXT PRIMARY KEY,
  telegram_user_id TEXT,
  telegram_username TEXT,
  player_id TEXT NOT NULL,
  product_id TEXT NOT NULL,
  product_title TEXT NOT NULL,
  uc_amount INTEGER NOT NULL,
  price_rub INTEGER NOT NULL,
  status TEXT NOT NULL DEFAULT 'PENDING_PAYMENT',
  payment_reference TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now')),
  FOREIGN KEY(product_id) REFERENCES products(id)
);

CREATE INDEX IF NOT EXISTS idx_orders_status ON orders(status);
CREATE INDEX IF NOT EXISTS idx_orders_telegram_user ON orders(telegram_user_id);

INSERT OR IGNORE INTO products (id, title, uc_amount, price_rub) VALUES
('uc60', '60 UC', 60, 0),
('uc325', '325 UC', 325, 0),
('uc660', '660 UC', 660, 0),
('uc1800', '1800 UC', 1800, 0);
