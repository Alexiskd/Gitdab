# 1) Build du frontend React
FROM node:20-alpine AS front
WORKDIR /front
COPY frontend/package*.json ./
RUN npm install
COPY frontend/ ./
RUN npm run build

# 2) Ubuntu 24.04 (noble) + Chromium Playwright : Django, API, bot et build React
FROM mcr.microsoft.com/playwright/python:v1.49.1-noble
ENV PYTHONDONTWRITEBYTECODE=1 PYTHONUNBUFFERED=1 DJANGO_DEBUG=0 FRONTEND_DIST=/app/frontend/dist
WORKDIR /app/backend
COPY backend/requirements.txt ./
RUN python3 -m pip install --no-cache-dir --break-system-packages -r requirements.txt
COPY backend/ ./
# Bureau de la machine : CV chiffré dans le repo, déchiffré ici avec CV_KEY (variable Render)
ARG CV_KEY
COPY os/ /tmp/os/
RUN CV_KEY="$CV_KEY" python3 /tmp/os/decrypt_bureau.py /tmp/os/Bureau /root/Bureau && rm -rf /tmp/os
COPY --from=front /front/dist /app/frontend/dist
EXPOSE 10000
CMD ["sh", "-c", "gunicorn config.wsgi:application --bind 0.0.0.0:${PORT:-10000} --workers 1 --threads 8 --timeout 120"]
