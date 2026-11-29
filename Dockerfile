FROM node:22-slim
WORKDIR /app
ENV NODE_ENV=production

# Dependencies first, so rebuilds are quick when only the code changes.
COPY package.json package-lock.json ./
RUN npm install --omit=dev

COPY src ./src
COPY public ./public
COPY migrations ./migrations

USER node
EXPOSE 3000
CMD ["node", "src/server.js"]
