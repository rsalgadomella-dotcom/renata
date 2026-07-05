import '@testing-library/jest-dom/vitest'

// Set SESSION_SECRET for tests if not already set
if (!process.env.SESSION_SECRET) {
  process.env.SESSION_SECRET = 'dev-secret-change-in-production'
}

// jsdom has no ResizeObserver, and reports 0×0 for element sizes, so Recharts'
// ResponsiveContainer never learns a size and renders nothing. This mock reports a
// fixed size on observe() so the charts (and their axis labels) actually render in tests.
class ResizeObserverMock {
  cb: ResizeObserverCallback
  constructor(cb: ResizeObserverCallback) {
    this.cb = cb
  }
  observe(el: Element) {
    const contentRect = { width: 800, height: 300, top: 0, left: 0, right: 800, bottom: 300, x: 0, y: 0 }
    this.cb([{ target: el, contentRect } as ResizeObserverEntry], this as unknown as ResizeObserver)
  }
  unobserve() {}
  disconnect() {}
}
global.ResizeObserver = ResizeObserverMock
