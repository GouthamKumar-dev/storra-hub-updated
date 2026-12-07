#!/usr/bin/env bash
# ==============================================================================
# STORRA 1-CLICK VPS DEPLOYMENT SCRIPT (DOCKER + CADDY AUTO-SSL)
# Turnkey setup for Ubuntu / Debian / Hetzner / Hostinger / DigitalOcean VPS
# ==============================================================================

set -euo pipefail

echo "========================================================"
echo "   🚀 STORRA 1-CLICK VPS DEPLOYMENT (DOCKER + CADDY)"
echo "========================================================"

# ── 1. Check Docker & Compose Installation ────────────────────────────────────
if ! command -v docker &> /dev/null; then
    echo "❌ Docker is not installed."
    echo "   Install Docker with: curl -fsSL https://get.docker.com | sh"
    exit 1
fi

if ! docker compose version &> /dev/null; then
    echo "❌ Docker Compose is not installed or available."
    exit 1
fi

echo "✓ Docker & Docker Compose detected."

# ── 2. Environment Configuration Check ────────────────────────────────────────
SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
REPO_ROOT="$(cd "$SCRIPT_DIR/../.." && pwd)"
cd "$REPO_ROOT"

if [ ! -f ".env" ]; then
    echo ""
    echo "⚠️  No .env file found. Let's configure your store:"
    read -rp "Enter Store Name [My Storra Store]: " STORE_NAME
    STORE_NAME="${STORE_NAME:-My Storra Store}"

    read -rp "Enter Custom Domain (e.g. store.mydomain.com) [localhost]: " DOMAIN_NAME
    DOMAIN_NAME="${DOMAIN_NAME:-localhost}"

    read -rp "Enter Let's Encrypt Admin Email (for free SSL alerts): " LETSENCRYPT_EMAIL
    LETSENCRYPT_EMAIL="${LETSENCRYPT_EMAIL:-admin@$DOMAIN_NAME}"

    read -rp "Enter MongoDB Atlas URL: " MONGO_URL
    if [ -z "$MONGO_URL" ]; then
        echo "❌ MONGO_URL is required to start Storra."
        exit 1
    fi

    # Generate cryptographic keys
    JWT_SECRET=$(openssl rand -hex 32 2>/dev/null || node -e "console.log(require('crypto').randomBytes(32).toString('hex'))")
    REFRESH_SECRET=$(openssl rand -hex 32 2>/dev/null || node -e "console.log(require('crypto').randomBytes(32).toString('hex'))")
    CSRF_SECRET=$(openssl rand -hex 32 2>/dev/null || node -e "console.log(require('crypto').randomBytes(32).toString('hex'))")

    cat <<EOF > .env
PORT=5000
NODE_ENV=production
DOMAIN_NAME=$DOMAIN_NAME
LETSENCRYPT_EMAIL=$LETSENCRYPT_EMAIL
ALLOWED_ORIGINS=https://$DOMAIN_NAME,http://$DOMAIN_NAME

MONGO_URL=$MONGO_URL
MONGO_MAX_POOL_SIZE=10
MONGO_MIN_POOL_SIZE=2

JWT_SECRET=$JWT_SECRET
REFRESH_TOKEN_SECRET=$REFRESH_SECRET
CSRF_SECRET=$CSRF_SECRET

STORE_NAME=$STORE_NAME
STOREFRONT_THEME_LAYOUT=classic
PAYMENT_GATEWAY_PROVIDER=razorpay
EOF

    echo "✓ Generated production .env file."
fi

# ── 3. Build & Launch Containers ──────────────────────────────────────────────
echo ""
echo "🔨 Building and starting Storra containers..."
docker compose up -d --build

# ── 4. Healthcheck Verification ───────────────────────────────────────────────
echo ""
echo "⏳ Waiting for Storra API container healthcheck to pass..."
MAX_ATTEMPTS=20
ATTEMPT=1
while [ $ATTEMPT -le $MAX_ATTEMPTS ]; do
    HEALTH_STATUS=$(docker inspect --format='{{json .State.Health.Status}}' storra-api 2>/dev/null || echo "\"unknown\"")
    if [ "$HEALTH_STATUS" = "\"healthy\"" ]; then
        echo "✓ Storra API is healthy!"
        break
    fi
    echo "   [Attempt $ATTEMPT/$MAX_ATTEMPTS] Status: $HEALTH_STATUS. Retrying in 3s..."
    sleep 3
    ATTEMPT=$((ATTEMPT + 1))
done

# ── 5. Deployment Summary ─────────────────────────────────────────────────────
echo ""
echo "========================================================"
echo "   🎉 STORRA IS LIVE ON YOUR VPS!"
echo "========================================================"
echo "   Containers Running:"
docker compose ps
echo ""
echo "   Caddy Auto-SSL Reverse Proxy:"
echo "   - HTTPS: https://${DOMAIN_NAME:-localhost}"
echo "   - HTTP:  http://${DOMAIN_NAME:-localhost} (redirects to HTTPS)"
echo ""
echo "   View live logs with: docker compose logs -f"
echo "========================================================"
