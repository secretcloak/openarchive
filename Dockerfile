FROM node:22-slim
WORKDIR /app
ENV NODE_ENV=production
COPY package*.json ./
RUN npm ci --omit=dev
COPY src ./src
COPY docs ./docs
USER node
EXPOSE 3000
CMD ["sh", "-c", "node src/db/migrate.js && node src/server.js"]
