-- VPS provider SKU mappings are separate from VMOS cloud-phone mappings.
-- Saving a mapping is catalogue configuration only; it never creates billable resources.
CREATE TABLE provider_vps_plan_mappings (
 id TEXT PRIMARY KEY,
 provider_id TEXT NOT NULL REFERENCES providers(id),
 product_id TEXT NOT NULL REFERENCES products(id),
 plan_id TEXT NOT NULL REFERENCES rental_plans(id),
 provider_sku_id TEXT NOT NULL,
 provider_region TEXT NOT NULL,
 provider_os_id TEXT,
 provider_os_name TEXT,
 provider_price_raw REAL,
 provider_price_currency TEXT,
 provider_price_unit_multiplier REAL NOT NULL DEFAULT 0,
 provider_cost_twd INTEGER,
 provider_fx_rate REAL,
 provider_fx_date TEXT,
 target_margin_bps INTEGER NOT NULL DEFAULT 3000 CHECK(target_margin_bps BETWEEN 0 AND 9000),
 active INTEGER NOT NULL DEFAULT 0 CHECK(active IN (0,1)),
 created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
 updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
 UNIQUE(provider_id,plan_id)
);
CREATE INDEX idx_provider_vps_mappings_product ON provider_vps_plan_mappings(product_id,active);
CREATE TABLE provider_vps_price_history (
 id TEXT PRIMARY KEY,
 mapping_id TEXT NOT NULL REFERENCES provider_vps_plan_mappings(id),
 provider_price_raw REAL NOT NULL,
 quote_currency TEXT NOT NULL,
 unit_multiplier REAL NOT NULL,
 fx_rate REAL NOT NULL,
 fx_date TEXT NOT NULL,
 cost_twd INTEGER NOT NULL,
 synced_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX idx_provider_vps_price_history_mapping ON provider_vps_price_history(mapping_id,synced_at DESC);
