# The TypeScript server for Cloud Run. Build from the repository root:
#   docker build -f Dockerfile.ts -t olat-mcp-ts .
# Node runs the .ts sources directly: 22.18 is the first Node 22 that strips types without
# a flag, so there is no build step. Both stages use the same image, pinned by digest.
FROM node:26.15.1-trixie-slim@sha256:a74d637856659a6f5bb7e8e815a0c9c0be1901711ae0d0279c1e8a53e8d0c27e AS deps
WORKDIR /app
COPY ts/package.json ts/package-lock.json ./
# Production dependencies only: no dev tools, and no playwright-core (only `login` needs it).
RUN npm ci --omit=dev --omit=optional --ignore-scripts --no-audit --no-fund

FROM node:26.15.1-trixie-slim@sha256:a74d637856659a6f5bb7e8e815a0c9c0be1901711ae0d0279c1e8a53e8d0c27e
ENV NODE_ENV=production
WORKDIR /app
# Owned by root, so the server's user cannot change its own code.
COPY --from=deps /app/node_modules ./node_modules
COPY ts/package.json ./
COPY ts/src ./src
USER node
ENTRYPOINT ["node", "src/hosts/node/cli/bin.ts"]
