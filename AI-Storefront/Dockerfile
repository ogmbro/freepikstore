FROM node:20-alpine

WORKDIR /app

# Install deps first (better caching)
COPY package.json package-lock.json ./
RUN npm ci

# Copy the rest
COPY . .

# Build (creates dist/)
RUN npm run build

ENV NODE_ENV=production
EXPOSE 5000

CMD ["npm", "run", "start"]
