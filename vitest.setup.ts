import '@testing-library/jest-dom/vitest'

// Set SESSION_SECRET for tests if not already set
if (!process.env.SESSION_SECRET) {
  process.env.SESSION_SECRET = 'dev-secret-change-in-production'
}
