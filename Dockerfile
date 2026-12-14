FROM node:22-alpine AS build
WORKDIR /app
COPY package*.json ./
RUN npm ci
COPY . .
RUN npm run build

FROM node:22-alpine
WORKDIR /app
ENV HOST=0.0.0.0 PORT=4300
COPY --from=build /app/dist ./dist
COPY --from=build /app/server ./server
COPY --from=build /app/public/data ./public/data
EXPOSE 4300
CMD ["node", "server/index.mjs"]
