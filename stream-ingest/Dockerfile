FROM node:22-alpine
RUN apk add --no-cache ca-certificates wget tar
RUN wget -q https://github.com/bluenviron/mediamtx/releases/download/v1.22.0/mediamtx_v1.22.0_linux_amd64.tar.gz -O /tmp/mediamtx.tar.gz \
    && tar -xzf /tmp/mediamtx.tar.gz -C /usr/local/bin mediamtx \
    && chmod 755 /usr/local/bin/mediamtx \
    && rm /tmp/mediamtx.tar.gz
WORKDIR /app
COPY package.json server.js ./
COPY mediamtx.yml /etc/mediamtx.yml
ENV PORT=3000
EXPOSE 3000 1935
CMD ["node", "server.js"]