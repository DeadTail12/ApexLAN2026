FROM node:22-alpine

ENV NODE_ENV=production
WORKDIR /app

# У проекта нет npm-зависимостей, поэтому npm install не нужен —
# просто копируем исходники.
COPY package.json server.js ./
COPY src ./src
COPY public ./public
COPY scripts ./scripts

# Каталог для данных турнира (монтируется томом из docker-compose).
RUN mkdir -p /app/data && chown -R node:node /app

USER node

EXPOSE 3000

HEALTHCHECK --interval=30s --timeout=5s --start-period=10s --retries=3 \
  CMD wget -qO /dev/null http://127.0.0.1:3000/ || exit 1

CMD ["node", "server.js"]
