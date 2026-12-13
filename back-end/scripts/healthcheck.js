/*
 * Docker's health check for the back-end container (see docker-compose.yml).
 * Exits with 0 (healthy) when GET /api/health answers, or 1 (unhealthy) when it doesn't.
 */
const port = process.env.PORT || 3000

try {
  const response = await fetch(`http://localhost:${port}/api/health`)
  process.exit(response.ok ? 0 : 1)
} catch {
  process.exit(1)
}
