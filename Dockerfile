FROM node:22-bookworm-slim
ENV NODE_ENV=production PYTHONUNBUFFERED=1 PYTHONDONTWRITEBYTECODE=1 ELO_PYTHON=/opt/sae-venv/bin/python
RUN apt-get update && apt-get install -y --no-install-recommends python3 python3-venv ca-certificates \
    && rm -rf /var/lib/apt/lists/* \
    && python3 -m venv /opt/sae-venv
WORKDIR /app
COPY SAE/package.json SAE/package-lock.json ./
COPY SAE/backend-node/package.json backend-node/package.json
RUN npm ci --omit=dev --no-audit --no-fund
COPY SAE/backend-python/requirements.txt backend-python/requirements.txt
RUN /opt/sae-venv/bin/pip install --no-cache-dir -r backend-python/requirements.txt
COPY --chown=node:node SAE/backend-node/ backend-node/
COPY --chown=node:node SAE/backend-python/ backend-python/
COPY --chown=node:node SAE/frontend/ frontend/
RUN mkdir -p /app/privado && chown node:node /app/privado && chmod 700 /app/privado
USER node
EXPOSE 10000
CMD ["node", "backend-node/server.js"]
