-- Bind each sellable CloudNest cloud-phone rental plan to a provider SKU.
-- This is catalogue metadata only; it never purchases or provisions a device.
CREATE TABLE provider_plan_mappings (
 id TEXT PRIMARY KEY,
 provider_id TEXT NOT NULL REFERENCES providers(id),
 product_id TEXT NOT NULL REFERENCES products(id),
 plan_id TEXT NOT NULL REFERENCES rental_plans(id),
 provider_sku_id TEXT NOT NULL,
 provider_region TEXT NOT NULL,
 country_code TEXT,
 android_version TEXT NOT NULL,
 provider_term_days INTEGER NOT NULL CHECK(provider_term_days>0),
 cost_minor INTEGER NOT NULL CHECK(cost_minor>=0),
 cost_currency TEXT NOT NULL DEFAULT 'USD' CHECK(length(cost_currency)=3),
 active INTEGER NOT NULL DEFAULT 0 CHECK(active IN (0,1)),
 created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
 updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
 UNIQUE(provider_id,plan_id)
);
CREATE INDEX idx_provider_plan_mappings_product ON provider_plan_mappings(product_id,active);
