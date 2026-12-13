# Back-end image: the Express server, run with `docker compose up` from the repo root.

FROM node:22-alpine

# Production mode: emails are really sent, and reset/verification links aren't shown in responses
ENV NODE_ENV=production

WORKDIR /app

# Install the packages first, so Docker can reuse this step when only the code changes.
# --omit=dev leaves out the test tools (mocha, chai, ...), which the server doesn't need.
COPY package.json ./
RUN npm install --omit=dev && npm cache clean --force

# Copy the code (.dockerignore leaves out node_modules, the tests and .env)
COPY . .

# Folder for uploaded resumes, owned by the "node" user so the server can save files in it
RUN mkdir -p public/uploads/resumes && chown -R node:node public/uploads

# Run as the "node" user instead of root, so a bug in the app can't change the rest of the container
USER node

EXPOSE 3000
CMD ["node", "server.js"]