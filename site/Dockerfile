ARG NODE_VERSION
FROM node:${NODE_VERSION}-bookworm-slim AS build
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci
COPY . .
ARG STRAPI_URL=https://cms.atelierlimoun.fr
ENV STRAPI_URL=$STRAPI_URL
ARG REBUILD_ID=dev
RUN echo "rebuild ${REBUILD_ID}" && npm run build

FROM node:${NODE_VERSION}-bookworm-slim AS runtime
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --omit=dev
COPY --from=build /app/dist ./dist
ENV HOST=0.0.0.0 PORT=80
EXPOSE 80
CMD ["node", "./dist/server/entry.mjs"]
