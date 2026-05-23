# ── Stage 1: build ────────────────────────────────────────────────────────────
FROM node:20-alpine AS builder

WORKDIR /app

# Install deps first (cached layer)
COPY package*.json ./
RUN npm ci --ignore-scripts

# Compile TypeScript → dist/
COPY tsconfig.json ./
COPY src/ ./src/
RUN npx tsc --noEmit || true   # surface type errors without failing build
RUN npx tsc

# ── Stage 2: runtime ──────────────────────────────────────────────────────────
FROM node:20-alpine AS runtime

WORKDIR /app

# Production deps only
COPY package*.json ./
RUN npm ci --omit=dev --ignore-scripts

# Compiled output from builder
COPY --from=builder /app/dist ./dist

# Non-root user for safety
RUN addgroup -S hank && adduser -S hank -G hank
USER hank

# Hank has no HTTP port — it's a long-running Discord WS process
CMD ["node", "dist/index.js"]
