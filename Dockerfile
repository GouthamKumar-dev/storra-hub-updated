# ==============================================================================
# STORRA E-COMMERCE - UNIVERSAL MULTI-STAGE DOCKERFILE
# Stage 1: Build React Frontend
# Stage 2: Compile TypeScript Backend
# Stage 3: Lightweight Alpine Production Runtime (< 150 MB)
# ==============================================================================

# ── Stage 1: Build Frontend ──────────────────────────────────────────────────
FROM node:22-alpine AS frontend-builder
WORKDIR /build/frontend

# Install dependencies (utilizing Docker layer caching)
COPY frontend/package*.json ./
RUN npm ci --ignore-scripts || npm install

# Copy frontend source and build static artifacts
COPY frontend/ ./
RUN npm run build

# ── Stage 2: Build Backend ───────────────────────────────────────────────────
FROM node:22-alpine AS backend-builder
WORKDIR /build/backend

# Install dependencies
COPY backend/package*.json ./
RUN npm ci --ignore-scripts || npm install

# Copy backend source and compile TypeScript to dist/
COPY backend/ ./
RUN npm run build || npx tsc

# ── Stage 3: Production Runner ───────────────────────────────────────────────
FROM node:22-alpine AS runner
WORKDIR /app

# Install curl for Docker healthcheck and dumb-init for PID 1 signal forwarding
RUN apk add --no-cache curl dumb-init

ENV NODE_ENV=production
ENV PORT=5000

# Install ONLY production dependencies to keep image minimal
COPY backend/package*.json ./
RUN npm ci --only=production --ignore-scripts || npm install --omit=dev

# Copy compiled backend from Stage 2
COPY --from=backend-builder /build/backend/dist /app/dist
COPY --from=backend-builder /build/backend/src /app/src

# Copy compiled frontend from Stage 1 into client/
COPY --from=frontend-builder /build/frontend/dist /app/client

# Create directories for persistent file uploads and hot-reloads
RUN mkdir -p /app/uploads /app/tmp && chown -R node:node /app

# Run as non-privileged user for enhanced security
USER node

EXPOSE 5000

# Health check endpoint
HEALTHCHECK --interval=30s --timeout=5s --start-period=15s --retries=3 \
  CMD curl -f http://localhost:5000/health || exit 1

ENTRYPOINT ["dumb-init", "--"]
CMD ["node", "dist/server.js"]
