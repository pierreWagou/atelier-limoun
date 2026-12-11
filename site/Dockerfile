FROM node:22.24.0-bookworm-slim AS build
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci
COPY . .
ARG STRAPI_URL=https://cms.atelierlimoun.fr
ENV STRAPI_URL=$STRAPI_URL
RUN npm run build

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
