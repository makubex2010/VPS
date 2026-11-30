-- Sandbox payment integration metadata. Secrets remain in Cloudflare Worker environment only.
ALTER TABLE payments ADD COLUMN merchant_trade_no TEXT;
ALTER TABLE payments ADD COLUMN payment_method TEXT;
ALTER TABLE payments ADD COLUMN payment_url TEXT;
ALTER TABLE payments ADD COLUMN updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP;
CREATE UNIQUE INDEX idx_payments_merchant_trade_no ON payments(merchant_trade_no) WHERE merchant_trade_no IS NOT NULL;
CREATE TABLE payment_events (
 id TEXT PRIMARY KEY,
 provider TEXT NOT NULL,
 event_key TEXT NOT NULL,
 order_id TEXT,
 payload_json TEXT NOT NULL DEFAULT '{}',
 processed_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
 UNIQUE(provider,event_key)
);
CREATE INDEX idx_payments_order_created ON payments(order_id,created_at);
