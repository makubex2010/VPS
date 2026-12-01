# OVHcloud VPS catalogue integration

## Scope

- Provider key: `ovhcloud`; seeded provider ID: `ovhcloud-vps`.
- OVHcloud replaces Contabo as the priority third-party VPS catalogue candidate.
- Contabo remains in the database for audit/history but migration 0017 disables it.
- VMOS Cloud phone integration and tables are untouched.

## Read-only API calls

The initial catalogue sync uses OVHcloud's public API and does not require API keys:

1. `GET /v1/order/catalog/public/vps?ovhSubsidiary=ASIA` — commercial VPS plans and catalog pricing.
2. `GET /v1/vps/order/rule/datacenter/aggregated?ovhSubsidiary=ASIA&planCodes=...` — datacenter availability per plan, including separate `linuxStatus` and `windowsStatus`.

The API base defaults to `https://api.us.ovhcloud.com` because the US API reference documents the ASIA subsidiary value. It can be changed in the seeded provider `config_json.apiBase` if the account's regional API endpoint needs to differ.

## Admin workflow

1. Apply migration `0017_ovhcloud_vps_provider.sql` to the Cloudflare D1 database.
2. Open Admin > Provider settings > OVHcloud VPS catalogue.
3. Click **同步 OVHcloud 目錄與庫存**.
4. Review plan count and plan/datacenter availability counts.
5. The cached catalogue is available to the VPS SKU mapping selector via `/api/admin/providers/vps-catalog?providerId=ovhcloud-vps`.

## Important limits / safety

- The stock endpoint reports availability states (for example `available`) and delivery lead-time metadata; it does not report an exact remaining unit count. The UI must not display an invented quantity.
- The sync is read-only. It does not create an order, VPS, or billable resource.
- Provider is seeded disabled. Do not enable paid provisioning until order-time price, mandatory options, taxes, billing term, OS and stock have been revalidated.
- Catalog price is retained with the currency returned by the catalogue locale. Raw values must not be treated as TWD or multiplied into rental terms until the billing period and mandatory options are confirmed.
- OVHcloud Public Cloud instance APIs are a separate product from OVHcloud VPS. This integration intentionally starts with the VPS product catalogue and its VPS-specific datacenter stock API.
