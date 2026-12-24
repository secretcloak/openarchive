# syntax=docker/dockerfile:1
# One image for Render's free plan: web app + capture worker + start script (deploy/render/start.mjs).
# Servers with Docker Compose use the separate Dockerfile and Dockerfile.worker instead.

FROM node:22-bookworm-slim AS build
WORKDIR /app
ENV NEXT_TELEMETRY_DISABLED=1
COPY package.json package-lock.json ./
RUN npm ci --no-audit --no-fund
COPY . .
RUN npm run build && npm run build:worker && node deploy/render/build-seed.mjs \
 # Only the packages the bundles leave external, at the versions the lockfile pins
 && node -e "const l=require('./package-lock.json').packages;const d={};for(const n of ['playwright-core','pg','pino','argon2','nodemailer'])d[n]=l['node_modules/'+n].version;require('fs').writeFileSync('dist/package.json',JSON.stringify({name:'openarchive-render',private:true,type:'module',dependencies:d},null,2))"

FROM node:22-bookworm-slim AS runner
ENV NODE_ENV=production \
    NEXT_TELEMETRY_DISABLED=1 \
    HOSTNAME=0.0.0.0 \
    STORAGE_DIR=/data/storage \
    PLAYWRIGHT_BROWSERS_PATH=/ms-playwright
WORKDIR /app/render
COPY --from=build /app/dist/package.json ./
RUN npm install --omit=dev --no-audit --no-fund \
 && npx playwright-core install --with-deps --only-shell chromium \
 && rm -rf /root/.npm /var/lib/apt/lists/* \
 && groupadd --system --gid 1001 app && useradd --system --uid 1001 --gid app --create-home app \
 && mkdir -p /data/storage && chown -R app:app /data
COPY --from=build /app/dist/worker.mjs /app/dist/seed.mjs /app/deploy/render/start.mjs ./
WORKDIR /app
COPY --from=build --chown=app:app /app/.next/standalone ./
COPY --from=build --chown=app:app /app/.next/static ./.next/static
COPY --from=build --chown=app:app /app/public ./public
COPY --from=build --chown=app:app /app/src/db/migrations ./src/db/migrations
USER app
CMD ["node", "render/start.mjs"]
