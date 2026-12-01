-- Supplier quote normalization and cost analysis.
-- No currency or quote unit is assumed: multiplier 0 means "not configured".
ALTER TABLE provider_plan_mappings ADD COLUMN provider_price_currency TEXT;
ALTER TABLE provider_plan_mappings ADD COLUMN provider_price_unit_multiplier REAL NOT NULL DEFAULT 0;
ALTER TABLE provider_plan_mappings ADD COLUMN target_margin_bps INTEGER NOT NULL DEFAULT 3000;
ALTER TABLE provider_plan_mappings ADD COLUMN provider_cost_twd INTEGER;
ALTER TABLE provider_plan_mappings ADD COLUMN provider_fx_rate REAL;
ALTER TABLE provider_plan_mappings ADD COLUMN provider_fx_date TEXT;
CREATE TABLE provider_price_history (
 id TEXT PRIMARY KEY,
 mapping_id TEXT NOT NULL REFERENCES provider_plan_mappings(id),
 provider_price_raw REAL NOT NULL,
 provider_price_source TEXT NOT NULL,
 quote_currency TEXT NOT NULL,
 unit_multiplier REAL NOT NULL,
 fx_rate REAL NOT NULL,
 fx_date TEXT NOT NULL,
 cost_twd INTEGER NOT NULL,
 synced_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX idx_provider_price_history_mapping ON provider_price_history(mapping_id,synced_at DESC);
