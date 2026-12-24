FROM node:24-bookworm-slim
WORKDIR /opt/studio
COPY package.json catalog.js sdk.js queue.js registry.js transport.js studio.js ./
COPY web/ ./web/
USER node
EXPOSE 4319
CMD ["node","studio.js","--container"]
