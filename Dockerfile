FROM node:22-bookworm-slim
WORKDIR /app
RUN apt-get update && apt-get install -y --no-install-recommends iputils-ping && rm -rf /var/lib/apt/lists/*
COPY package.json package-lock.json ./
RUN npm ci --omit=dev
COPY server.js host-check.js ./
COPY public ./public
ENV PORT=3000
ENV BIND_HOST=0.0.0.0
EXPOSE 3000
CMD ["node", "server.js"]
