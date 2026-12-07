# PostBus India Post Extension (`postbus-india-post`)

Integrates Storra with **PostBus Merchant API v1** (`https://www.postbus.in/api/merchant/v1`) to sync confirmed orders to PostBus, explicitly book India Post consignments, fetch shipping labels (PDF), and receive HMAC-SHA256 signed tracking webhooks.

---

## 🚦 4-Gate Hosting & Blast-Radius Triage

- [x] **Gate 1 (No >30s background jobs)**: Webhook receiver & 6s API calls complete immediately.
- [x] **Gate 2 (No >10MB parsing)**: JSON payloads & single shipping label PDFs only.
- [x] **Gate 3 (No native binaries)**: Pure TypeScript + native `fetch` + `crypto`.
- [x] **Gate 4 (Zero core schema mutations)**: Stores PostBus order/shipment/AWB/event IDs inside `Order.customMetadata["postbus-india-post"]` and settings inside `AppSetting.POSTBUS_CONFIG`.

---

## 🔑 Required Scopes & Configuration

Generate a workspace Bearer key (`pb_live_...`) in PostBus (`Dashboard -> Integrations -> Developer API`) with scopes:
`orders:read`, `orders:write`, `shipments:read`, `shipments:book`, `tracking:read`, `labels:read`.

Configure either in MongoDB (`PUT /api/extensions/postbus/config`) or store `.env`:
```env
ENABLED_EXTENSIONS="postbus-india-post"
FEATURE_POSTBUS_SHIPPING=true
POSTBUS_API_KEY="pb_live_..."
POSTBUS_WEBHOOK_SECRET="whsec_..."
POSTBUS_AUTO_SYNC=true
POSTBUS_AUTO_BOOK=false
POSTBUS_DEFAULT_WEIGHT_GRAMS=500
```

Webhook endpoint for PostBus dashboard subscription:
`https://<your-store-domain>/api/extensions/postbus/webhook`
