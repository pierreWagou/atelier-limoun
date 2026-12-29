ARG NODE_VERSION
FROM node:${NODE_VERSION}-bookworm-slim AS builder
ARG BUILD_SHA=unknown
ENV BUILD_SHA=$BUILD_SHA
WORKDIR /app
RUN apt-get update && apt-get install -y --no-install-recommends python3 make g++ && rm -rf /var/lib/apt/lists/*
COPY package.json package-lock.json ./
RUN npm ci
COPY . .
RUN npm run build
RUN npm prune --omit=dev

FROM node:${NODE_VERSION}-bookworm-slim
ARG BUILD_SHA=unknown
WORKDIR /app
COPY --from=builder /app/package.json /app/package-lock.json ./
COPY --from=builder /app/tsconfig.json ./tsconfig.json
COPY --from=builder /app/node_modules ./node_modules
COPY --from=builder /app/dist ./dist
COPY --from=builder /app/public ./public
COPY --from=builder /app/email-icons ./email-icons
COPY --from=builder /app/database ./database
COPY --from=builder /app/favicon.png ./favicon.png
COPY --from=builder /app/src ./src
COPY --from=builder /app/config ./config
COPY --from=builder /app/types ./types
EXPOSE 1337
ENV BUILD_SHA=$BUILD_SHA
ENV HOST=0.0.0.0 PORT=1337 NODE_ENV=production
CMD ["npm", "start"]
