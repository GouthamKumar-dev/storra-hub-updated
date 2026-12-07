# Deploying Storra on a VPS (Docker + Caddy Auto-SSL)

This guide walks you through deploying your store to any $3–$5/month cloud VPS (**Hetzner Cloud, Hostinger VPS, DigitalOcean, Hetzner, AWS Lightsail, Linode**) with **automated, free Let's Encrypt SSL certificates**.

---

## 🏗️ Architecture

```
Internet (Shoppers & Admin)
          │
          ▼ (Ports 80 & 443 + HTTP/3 QUIC)
┌──────────────────────────────────────────────┐
│  Host VPS (Ubuntu 22.04 / Debian 12)         │
│                                              │
│   ┌────────────────────────────────────────┐ │
│   │  Caddy Auto-SSL Reverse Proxy          │ │
│   │  • Automatic Let's Encrypt SSL         │ │
│   │  • HTTP to HTTPS 301 redirection       │ │
│   │  • Zstandard & Gzip compression        │ │
│   │  • WebSocket upgrade for Socket.IO     │ │
│   │  • Direct /uploads static cache        │ │
│   └───────────────────┬────────────────────┘ │
│                       │                      │
│            Internal Bridge Network           │
│                       │                      │
│   ┌───────────────────▼────────────────────┐ │
│   │  Storra API & Storefront (Node.js 22)  │ │
│   │  • Express API on port 5000            │ │
│   │  • React Storefront & Admin SPA        │ │
│   │  • Dynamic SEO & OpenGraph Injection   │ │
│   │  • MongoDB Atlas Free Tier connection  │ │
│   └────────────────────────────────────────┘ │
└──────────────────────────────────────────────┘
```

---

## ⚡ Quick Start (In 3 Commands)

### 1. Point Your Domain's DNS
In your domain registrar (GoDaddy, Namecheap, Cloudflare):
- Create an **A Record**:
  - **Host**: `@` (or subdomain like `shop`)
  - **Points to**: `YOUR_VPS_PUBLIC_IP`
  - **TTL**: `Auto` or `300`

---

### 2. Connect to Your VPS
```bash
ssh root@YOUR_VPS_IP
```

If Docker is not installed on your VPS, install it with one command:
```bash
curl -fsSL https://get.docker.com | sh
```

---

### 3. Clone Repository & Run 1-Click Deployer
```bash
git clone <your-repository-url> storra
cd storra

# Make deployer executable and run:
chmod +x backend/scripts/deployVps.sh
./backend/scripts/deployVps.sh
```

The script will prompt for your store domain and MongoDB Atlas URL, automatically generate secure crypto keys, build the containers, and launch **Caddy** with automatic HTTPS.

---

## 🛠️ Management Commands

| Action | Command |
| :--- | :--- |
| **Check container health** | `docker compose ps` |
| **Stream live application logs** | `docker compose logs -f api` |
| **Stream Caddy SSL logs** | `docker compose logs -f caddy` |
| **Restart services** | `docker compose restart` |
| **Rebuild with new changes** | `docker compose up -d --build` |
| **Stop store** | `docker compose down` |

---

## 🔒 Automated SSL Renewal
Caddy manages Let's Encrypt / ZeroSSL certificates automatically:
- Certificates are requested on first incoming HTTPS request.
- Auto-renewed 30 days before expiration.
- Certificates are persisted across container restarts in the `storra_caddy_data` Docker volume.
