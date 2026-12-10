FROM mcr.microsoft.com/playwright:v1.51.0-noble

WORKDIR /app

COPY package*.json ./
RUN npm ci

COPY . .

ENV CI=true
CMD ["sh", "-c", "npm run typecheck && npm run test:ai && npm test && npm run ai:triage && npm run ai:gate"]
