# Node.js 20 LTS backend (Fastify API)
FROM node:20-alpine

WORKDIR /app

# Install dependencies first for better layer caching.
COPY package.json ./
# Dev deps (nodemon, faker for seeding) are needed in this prototype container.
RUN npm install

# Application source (also bind-mounted in docker-compose for hot reload).
COPY . .

EXPOSE 3001

CMD ["npm", "run", "dev"]
