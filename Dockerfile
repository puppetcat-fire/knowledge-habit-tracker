# humansneeds.com 只需要 Node 22+ 和 express，没有构建步骤。
FROM node:22-alpine

ENV NODE_ENV=production \
    HOST=0.0.0.0 \
    PORT=3000 \
    DATA_DIR=/data

WORKDIR /app

COPY package.json package-lock.json ./
RUN npm ci --omit=dev --ignore-scripts

# 站点入口、两个应用、种子树和反馈接口
COPY server.js seed-catalog.js demand-graph.js state-sync.js app.js habit-offline-worker.js index.html style.css platform.html platform.js platform.css overlay.html overlay.js ./
COPY account-email.js account-form.js account-form.css ./
COPY knowledge-service.js archive-service.js profile-service.js practice-discussion.js storage-transaction.js product-rules.js account-backup.js personal-home.js product.html product.js ./
COPY prototypes/community-review/integration/action-state.cjs prototypes/community-review/integration/path-bookmark-schema.cjs prototypes/community-review/integration/tutorial-bookmark-schema.cjs ./prototypes/community-review/integration/
COPY site ./site
COPY seed-trees ./seed-trees
COPY tools ./tools

RUN mkdir -p /data && chown -R node:node /app /data

USER node
VOLUME ["/data"]
EXPOSE 3000

HEALTHCHECK --interval=30s --timeout=5s --start-period=10s --retries=3 \
  CMD node -e "fetch('http://127.0.0.1:3000/health').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"

CMD ["node", "server.js"]
