FROM node:20

WORKDIR /app

# Install dependencies
COPY package.json ./
RUN npm install

# Copy the rest of the app
COPY . .

# Build and run
RUN npm run build

CMD ["npm", "start"]
