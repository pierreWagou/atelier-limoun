FROM node:22.24.0-bookworm-slim AS build
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci
COPY . .
ARG STRAPI_URL=https://cms.atelierlimoun.fr
ENV STRAPI_URL=$STRAPI_URL
# Content-publish rebuilds must not hit the layer cache: `astro build` bakes
# the live CMS, invisible to Docker's cache key. CI passes a fresh REBUILD_ID
# (workflow run id) so this step always re-runs; layers above stay cached.
ARG REBUILD_ID=dev
RUN echo "rebuild ${REBUILD_ID}" && npm run build

# Standalone Node serves the static pages plus the single SSR route
# (src/pages/preview.astro, `export const prerender = false`). Runtime env
# (Dokploy): STRAPI_PREVIEW_TOKEN + PREVIEW_SECRET for draft preview.
FROM node:22.24.0-bookworm-slim AS runtime
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --omit=dev
COPY --from=build /app/dist ./dist
ENV HOST=0.0.0.0 PORT=80
EXPOSE 80
CMD ["node", "./dist/server/entry.mjs"]
