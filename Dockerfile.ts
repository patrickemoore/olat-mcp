# The TypeScript server for Cloud Run. Build from the repository root:
#   docker build -f Dockerfile.ts -t olat-mcp-ts .
# Node runs the .ts sources directly: 22.18 is the first Node 22 that strips types without
# a flag, so there is no build step. Both stages use the same image, pinned by digest.
FROM node:26.14.0-trixie-slim@sha256:0266f6c9d930c7e62881a56f737231ea23fc02b0e96703da0784a09032f71389 AS deps
WORKDIR /app
COPY ts/package.json ts/package-lock.json ./
# Production dependencies only: no dev tools, and no playwright-core (only `login` needs it).
RUN npm ci --omit=dev --omit=optional --ignore-scripts --no-audit --no-fund

FROM node:26.14.0-trixie-slim@sha256:0266f6c9d930c7e62881a56f737231ea23fc02b0e96703da0784a09032f71389
ENV NODE_ENV=production
WORKDIR /app
# Owned by root, so the server's user cannot change its own code.
COPY --from=deps /app/node_modules ./node_modules
COPY ts/package.json ./
COPY ts/src ./src
USER node
ENTRYPOINT ["node", "src/hosts/node/cli/bin.ts"]
