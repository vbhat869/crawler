# Official Playwright image ships Chromium + all system deps pre-installed.
FROM mcr.microsoft.com/playwright:v1.40.0-jammy

WORKDIR /app

COPY package*.json ./
RUN npm install

COPY . .

# Run via tsx so the source is the source of truth (no separate build step in dev).
CMD ["npx", "tsx", "src/index.ts"]
