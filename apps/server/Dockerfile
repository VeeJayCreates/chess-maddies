# Used from dist/, after "npm run build". Holds no secrets: they arrive when the server starts.
FROM node:24-slim
WORKDIR /app
ENV NODE_ENV=production
COPY server.mjs ./
COPY migrations ./migrations
USER node
EXPOSE 8080
CMD ["node", "--enable-source-maps", "server.mjs"]
