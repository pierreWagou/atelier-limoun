FROM node:22.22.3-bookworm-slim
WORKDIR /app
RUN apt-get update && apt-get install -y --no-install-recommends python3 make g++ && rm -rf /var/lib/apt/lists/*
COPY package.json package-lock.json ./
RUN npm ci
COPY . .
RUN npm run build
EXPOSE 1337
ENV HOST=0.0.0.0 PORT=1337 NODE_ENV=production
CMD ["npm", "start"]
