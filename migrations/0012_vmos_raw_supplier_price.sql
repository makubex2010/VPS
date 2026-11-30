-- Store the VMOS catalogue price as a raw provider quote until its currency/unit is confirmed.
ALTER TABLE provider_plan_mappings ADD COLUMN provider_price_raw REAL;
ALTER TABLE provider_plan_mappings ADD COLUMN provider_price_source TEXT;
ALTER TABLE provider_plan_mappings ADD COLUMN provider_price_synced_at TEXT;
