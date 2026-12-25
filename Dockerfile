# Multi-stage Dockerfile for Portal Walter Luiz Heck (Node 22 + React + Express + PostgreSQL / Drizzle)
# Optimized for Oracle Cloud Always Free (x86_64 & ARM64) and low-RAM Ubuntu 24.04 VPS

# Stage 1: Build Frontend & Bundle Backend
FROM node:22-slim AS builder
WORKDIR /app

ENV NODE_OPTIONS="--max-old-space-size=512"

COPY package.json ./
RUN npm install --legacy-peer-deps --no-audit --no-fund --maxsockets=3

COPY . .

ARG VITE_GOOGLE_MAPS_API_KEY=""
ENV VITE_GOOGLE_MAPS_API_KEY=${VITE_GOOGLE_MAPS_API_KEY}

RUN npm run build \
 && npx --no-install esbuild server.ts \
      --bundle \
      --platform=node \
      --format=esm \
      --packages=external \
      --outfile=dist-server/server.mjs \
 && npm prune --omit=dev --legacy-peer-deps

# Stage 2: Production Runner
FROM node:22-slim AS runner
WORKDIR /app

ENV NODE_ENV=production
ENV PORT=3000

COPY --from=builder /app/package.json ./package.json
COPY --from=builder /app/node_modules ./node_modules
COPY --from=builder /app/dist ./dist
COPY --from=builder /app/dist-server ./dist-server
COPY --from=builder /app/public ./public
COPY --from=builder /app/firebase-applet-config.json ./firebase-applet-config.json
COPY --from=builder /app/src/db ./src/db

RUN mkdir -p /app/public/assets/uploads \
 && chown -R node:node /app/public/assets/uploads

USER node

EXPOSE 3000

HEALTHCHECK --interval=30s --timeout=5s --start-period=20s --retries=3 \
  CMD node -e "fetch('http://127.0.0.1:3000/api/v1/health').then(r => process.exit(r.ok ? 0 : 1)).catch(() => process.exit(1))"

CMD ["node", "--max-old-space-size=256", "dist-server/server.mjs"]
