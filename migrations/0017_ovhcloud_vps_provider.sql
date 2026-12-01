-- OVHcloud VPS catalogue provider. Catalog and stock checks are public/read-only.
-- Contabo is retained for audit/history but disabled as requested.
UPDATE providers SET active=0 WHERE adapter_key='contabo';
INSERT INTO providers (id,category,name,adapter_key,mode,secret_ref,config_json,active)
VALUES ('ovhcloud-vps','vps','OVHcloud VPS','ovhcloud','third_party',NULL,'{"apiBase":"https://api.us.ovhcloud.com","subsidiary":"ASIA"}',0)
ON CONFLICT(id) DO NOTHING;
