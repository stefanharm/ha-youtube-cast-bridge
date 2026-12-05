ARG BUILD_FROM
FROM node:22-alpine

WORKDIR /app
COPY app/package.json app/package-lock.json ./
RUN npm ci --omit=dev && npm cache clean --force
COPY app/src ./src

CMD ["node", "src/index.js"]
