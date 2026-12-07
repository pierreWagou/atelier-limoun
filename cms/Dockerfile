FROM node:22.22.3-bookworm-slim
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
COPY --chmod=755 docker-entrypoint.sh /usr/local/bin/docker-entrypoint.sh
ENTRYPOINT ["docker-entrypoint.sh"]
EXPOSE 1337
ENV HOST=0.0.0.0 PORT=1337 NODE_ENV=production
CMD ["npm", "start"]
