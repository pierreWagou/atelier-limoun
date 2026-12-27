### Builder: full toolchain + devDeps to compile the admin panel and server.
# Node version comes from the root .node-version, passed by CI as a build-arg
# (locally: docker build --build-arg NODE_VERSION=$(cat ../.node-version) cms)
ARG NODE_VERSION
FROM node:${NODE_VERSION}-bookworm-slim AS builder
# Baked commit SHA, announced to CI on boot so the site rebuilds against
# this CMS version (see announceBuild in src/index.ts). 'unknown' = local
# builds, which must never announce.
ARG BUILD_SHA=unknown
ENV BUILD_SHA=$BUILD_SHA
WORKDIR /app
RUN apt-get update && apt-get install -y --no-install-recommends python3 make g++ && rm -rf /var/lib/apt/lists/*
COPY package.json package-lock.json ./
RUN npm ci
COPY . .
RUN npm run build
# Strip devDeps (tsc, @types) — dist/ is prebuilt, the runtime never compiles.
RUN npm prune --omit=dev

### Runtime: production deps + build output only. No toolchain, no npm
### cache, no source cruft — keeps pulls small and the disk pressure down.
FROM node:${NODE_VERSION}-bookworm-slim
# Re-declared: ARGs do not propagate across stages.
ARG BUILD_SHA=unknown
WORKDIR /app
COPY --from=builder /app/package.json /app/package-lock.json ./
# tsconfig.json is runtime-relevant: `strapi start` resolves distDir from
# it (no tsconfig → distDir falls back to /app, config never loads, boot
# crashes on db.config.connection). Cheap, keep it.
COPY --from=builder /app/tsconfig.json ./tsconfig.json
COPY --from=builder /app/node_modules ./node_modules
COPY --from=builder /app/dist ./dist
COPY --from=builder /app/public ./public
# Email icons live outside public/: the /app/public volume mount shadows
# image files there, so they would never reach deployed containers.
COPY --from=builder /app/email-icons ./email-icons
COPY --from=builder /app/database ./database
COPY --from=builder /app/favicon.png ./favicon.png
COPY --chmod=755 docker-entrypoint.sh /usr/local/bin/docker-entrypoint.sh
ENTRYPOINT ["docker-entrypoint.sh"]
EXPOSE 1337
ENV BUILD_SHA=$BUILD_SHA
ENV HOST=0.0.0.0 PORT=1337 NODE_ENV=production
CMD ["npm", "start"]
