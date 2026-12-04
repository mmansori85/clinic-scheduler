# Stage 1: Build Vite React SPA
ARG IMAGE_REGISTRY=
FROM ${IMAGE_REGISTRY}node:20-alpine AS builder
WORKDIR /app
COPY package*.json ./
RUN npm ci
COPY . .
RUN npm run build

# Stage 2: Serve static bundle + reverse-proxy API & WebSockets via Nginx
FROM ${IMAGE_REGISTRY}nginx:1.27-alpine
COPY --from=builder /app/dist /usr/share/nginx/html
COPY nginx.conf /etc/nginx/conf.d/default.conf
EXPOSE 80
CMD ["nginx", "-g", "daemon off;"]
