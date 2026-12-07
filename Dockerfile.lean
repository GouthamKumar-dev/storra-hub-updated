# ==============================================================================
# STORRA E-COMMERCE - LEAN PRE-BUILT RUNNER DOCKERFILE
# For low-resource VPS (512MB - 1GB RAM) avoiding in-container build overhead
# ==============================================================================

FROM node:22-alpine AS runner
WORKDIR /app

RUN apk add --no-cache curl dumb-init

ENV NODE_ENV=production
ENV PORT=5000

# Install ONLY production dependencies
COPY backend/package*.json ./
RUN npm ci --only=production --ignore-scripts || npm install --omit=dev

# Copy pre-compiled dist/ and source fallback
COPY backend/dist ./dist
COPY backend/src ./src

# Copy pre-compiled frontend build into client/
COPY frontend/dist ./client

# Create directories for persistent uploads
RUN mkdir -p /app/uploads /app/tmp && chown -R node:node /app

USER node

EXPOSE 5000

HEALTHCHECK --interval=30s --timeout=5s --start-period=15s --retries=3 \
  CMD curl -f http://localhost:5000/health || exit 1

ENTRYPOINT ["dumb-init", "--"]
CMD ["node", "dist/server.js"]
