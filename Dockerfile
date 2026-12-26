FROM node:24-alpine
WORKDIR /app
COPY package.json .
RUN npm install --omit=dev
COPY shared shared
COPY booking-service booking-service
COPY gateway gateway
