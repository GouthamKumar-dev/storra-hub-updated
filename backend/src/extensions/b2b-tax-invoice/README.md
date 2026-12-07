# B2b Tax Invoice (`b2b-tax-invoice`)

B2B GST Tax Invoicing and PO Number Capturing

---

## 🚦 The 4-Gate Hosting & Blast-Radius Triage

Before deploying this extension for a client, check off the 4 triage gates:

- [ ] **Gate 1: Does it need a background cron / job running > 30 seconds?**
  * *If YES*: Shared web hosting will kill this process. Deploy this client on VPS or Docker.
  * *If NO*: Safe for shared hosting.
- [ ] **Gate 2: Does it parse files > 10MB (e.g. bulk catalog XML, high-res video)?**
  * *If YES*: Shared hosting RAM limit (512MB-1GB) will trigger Out-Of-Memory. Use a VPS.
  * *If NO*: Safe for shared hosting.
- [ ] **Gate 3: Does it require custom OS binaries (Puppeteer, FFmpeg, Redis, custom CLI)?**
  * *If YES*: cPanel shared hosting cannot execute non-standard binaries. Use a VPS.
  * *If NO*: Safe for shared hosting.
- [ ] **Gate 4: Does it alter the checkout data model?**
  * *Never modify Prisma/Mongoose `Order` schema directly!*
  * Store all custom client fields inside `order.customMetadata["b2b-tax-invoice"]` to maintain single-codebase compatibility.

---

## 🔌 How to Activate for a Client

In the target client's `.env` or cPanel environment configuration:

```env
# Comma-separated list of active extensions for this specific client
ENABLED_EXTENSIONS="sample-custom-alerts,b2b-tax-invoice"
```

If `b2b-tax-invoice` is NOT included in `ENABLED_EXTENSIONS`, this module is completely dormant with **zero execution overhead and zero blast radius**.
