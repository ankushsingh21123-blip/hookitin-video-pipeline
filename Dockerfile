# ShortForge API (Node.js + TypeScript). Written, NOT executed on the build VM
# (Docker is not installed there) — run on a machine with Docker to verify.
FROM node:22-slim
RUN apt-get update && apt-get install -y --no-install-recommends ffmpeg \
    && rm -rf /var/lib/apt/lists/*
WORKDIR /app/server
COPY server/package.json server/package-lock.json ./
RUN npm ci --omit=dev
COPY server/ ./
RUN npm run build
ENV PORT=3000
EXPOSE 3000
CMD ["node", "dist/src/main.js"]
