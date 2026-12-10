FROM node:24-bookworm-slim AS build
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci
COPY . .
RUN npm run build \
    && printf '%s\n' "document.head.insertAdjacentHTML('beforeend', '<meta name=\"minesafe-api\" content=\"/api\">');" > dist/MineSafe/browser/minesafe-config.js \
    && cp dist/MineSafe/browser/index.csr.html dist/MineSafe/browser/index.html

FROM nginxinc/nginx-unprivileged:1.30-alpine
COPY nginx.conf /etc/nginx/conf.d/default.conf
COPY --from=build /app/dist/MineSafe/browser /usr/share/nginx/html
EXPOSE 8080
