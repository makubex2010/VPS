# DigitalOcean VPS / Droplets integration

## Scope

- Provider ID: `digitalocean-vps`; adapter key: `digitalocean`.
- DigitalOcean Droplets are treated as VPS inventory.
- The initial integration is read-only: account token verification and catalogue synchronization.
- Provider is seeded disabled and activation is explicitly blocked until paid provisioning and lifecycle operations are implemented and tested.
- Existing OVHcloud and VMOS integrations are unchanged.

## Cloudflare setup

1. Apply migration `0018_seed_digitalocean_vps_provider.sql`.
2. Create a DigitalOcean Personal Access Token and store it in Cloudflare Worker Secrets as `DIGITALOCEAN_API_TOKEN`.
3. Set the provider's Secret name to `DIGITALOCEAN_API_TOKEN` if it has been edited.
4. Use the admin provider panel to test the API and sync the catalogue.

Suggested minimum token scopes for this read-only integration:
- `account:read` for `GET /v2/account` token verification.
- `regions:read` for `GET /v2/regions`.
- `sizes:read` for `GET /v2/sizes`.
- `image:read` for `GET /v2/images?type=distribution`.

Do not grant `droplet:create`, `droplet:update`, or `droplet:delete` for the catalogue-only stage.

## API endpoints used

- `GET https://api.digitalocean.com/v2/account` — validate token.
- `GET /v2/regions?per_page=200` — regions and size availability by region.
- `GET /v2/sizes?per_page=200` — Droplet hardware plans and USD hourly/monthly prices.
- `GET /v2/images?type=distribution&per_page=200` — public distribution images, paginated.

The sync persists region, plan, OS image, and size/region combination snapshots to `provider_vps_catalog_snapshots`. It stores the API's USD pricing without converting it to TWD.

## Safety and remaining work

- The catalogue sync does not create, modify, power on/off, reboot, or delete Droplets.
- The status endpoint blocks enabling the DigitalOcean provider.
- A complete sales integration still needs create-Droplet provisioning with order idempotency, create-action polling, encrypted credentials/access delivery, and tested power/resize/rebuild/delete lifecycle operations.
- Only implement those billable operations after confirming the account's billing model, regions, OS choices, firewall/SSH key policy, backups, IPv6 and monitoring add-ons, and customer-facing pricing.
