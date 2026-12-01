-- Cached, read-only VPS supplier catalog snapshots. Kept separate from VMOS inventory.
CREATE TABLE provider_vps_catalog_snapshots (
  id TEXT PRIMARY KEY,
  provider_id TEXT NOT NULL REFERENCES providers(id),
  catalog_type TEXT NOT NULL CHECK(catalog_type IN ('region','plan','operating_system','package','image')),
  catalog_key TEXT NOT NULL,
  region_code TEXT,
  display_name TEXT NOT NULL,
  price_raw REAL,
  price_currency TEXT,
  data_json TEXT NOT NULL,
  available INTEGER NOT NULL DEFAULT 1 CHECK(available IN (0,1)),
  fetched_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE(provider_id,catalog_type,catalog_key)
);
CREATE INDEX idx_provider_vps_catalog_provider_type ON provider_vps_catalog_snapshots(provider_id,catalog_type,available);
CREATE INDEX idx_provider_vps_catalog_fetched ON provider_vps_catalog_snapshots(fetched_at DESC);
