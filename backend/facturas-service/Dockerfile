# facturas-service: imagen multi-etapa (fase VMs). Las variables llegan desde docker-compose, no hay .env dentro.
FROM node:lts-slim AS compilacion
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci
COPY tsconfig.json tsconfig.build.json nest-cli.json ./
COPY src ./src
RUN npm run build

FROM node:lts-slim
ENV NODE_ENV=production
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --omit=dev && npm cache clean --force
COPY --from=compilacion /app/dist ./dist
USER node
EXPOSE 3001
CMD ["node", "dist/main.js"]
