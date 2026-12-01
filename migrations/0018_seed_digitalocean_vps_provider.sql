-- DigitalOcean VPS/Droplet catalogue provider (read-only until provisioning is separately enabled).
INSERT INTO providers (id,category,name,adapter_key,mode,secret_ref,config_json,active)
VALUES ('digitalocean-vps','vps','DigitalOcean Droplets','digitalocean','third_party','DIGITALOCEAN_API_TOKEN','{"apiBase":"https://api.digitalocean.com"}',0)
ON CONFLICT(id) DO NOTHING;
