# Stage 1: Build TypeScript
ARG IMAGE_REGISTRY=
FROM ${IMAGE_REGISTRY}node:20-alpine AS builder
WORKDIR /app
COPY package*.json tsconfig.json ./
RUN npm ci
COPY src/ ./src
RUN npm run build

# Stage 2: Minimal Production Runtime
FROM ${IMAGE_REGISTRY}node:20-alpine AS runner
WORKDIR /app
ENV NODE_ENV=production
COPY package*.json ./
RUN npm ci --omit=dev && npm cache clean --force
COPY --from=builder /app/dist ./dist
COPY --from=builder /app/src/db/schema.sql ./dist/db/schema.sql

USER node
EXPOSE 3001
CMD ["node", "dist/server.js"]
