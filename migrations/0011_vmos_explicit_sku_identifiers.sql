-- Keep VMOS product-group, device-configuration and rental-package identifiers distinct.
-- This migration changes catalogue metadata only and does not create supplier orders.
ALTER TABLE provider_plan_mappings ADD COLUMN provider_product_id TEXT;
ALTER TABLE provider_plan_mappings ADD COLUMN provider_config_id TEXT;
