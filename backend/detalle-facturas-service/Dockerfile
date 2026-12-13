# detalle-facturas-service: imagen multi-etapa (fase VMs). Las variables llegan desde docker-compose, no hay .env dentro.

# --- Etapa 1: compilación (TypeScript → JavaScript en dist/) ---
FROM node:lts-slim AS compilacion
WORKDIR /app
# Primero solo package*.json: si no cambian, Docker reutiliza la capa de npm ci (más rápido).
COPY package.json package-lock.json ./
# Instala TODAS las dependencias (también las de desarrollo, necesarias para compilar).
RUN npm ci
COPY tsconfig.json tsconfig.build.json nest-cli.json ./
COPY src ./src
# nest build genera dist/main.js y el resto del código compilado.
RUN npm run build

# --- Etapa 2: imagen final, pequeña: sin TypeScript, sin código fuente ni dependencias de desarrollo ---
FROM node:lts-slim
ENV NODE_ENV=production
WORKDIR /app
COPY package.json package-lock.json ./
# Solo dependencias de producción; se borra la caché de npm para que la imagen pese menos.
RUN npm ci --omit=dev && npm cache clean --force
# Se copia únicamente el resultado compilado de la etapa 1.
COPY --from=compilacion /app/dist ./dist
# Se ejecuta con el usuario sin privilegios "node", no como root.
USER node
# Puerto interno; NO se publica fuera: solo el gateway Nginx llega a él por la red de Docker.
EXPOSE 3002
# Comando que arranca el servicio al iniciar el contenedor.
CMD ["node", "dist/main.js"]
