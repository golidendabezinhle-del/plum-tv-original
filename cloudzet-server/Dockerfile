FROM node:22-bookworm-slim
WORKDIR /app
ENV NODE_ENV=production
COPY package*.json ./
RUN npm install --omit=dev
COPY . .
RUN mkdir -p /data && chown -R node:node /app /data
USER node
ENV PORT=8080
EXPOSE 8080
CMD ["npm","start"]
