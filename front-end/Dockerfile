# Front-end image: builds the React app, then serves it with nginx.
# Run with `docker compose up` from the repo root.

# Stage 1: build the app into dist/ (plain HTML, CSS and JavaScript)
FROM node:22-alpine AS build
WORKDIR /app
COPY package.json ./
RUN npm install
COPY . .
RUN npm run build

# Stage 2: serve the built files with nginx. Only dist/ is copied over, so Node and
# node_modules aren't in the final image, which keeps it small.
FROM nginx:1.27-alpine
COPY nginx.conf /etc/nginx/conf.d/default.conf
COPY --from=build /app/dist /usr/share/nginx/html
EXPOSE 80