import {
  vi,
} from "vitest"

// jsdom has no IntersectionObserver; tests drive visibility with `intersect`
const observers = new Set()

export class MockIntersectionObserver {
  constructor(callback, options) {
    this.callback = callback
    this.options = options
    this.elements = new Set()
    observers.add(this)
  }

  observe(el) {
    this.elements.add(el)
  }

  unobserve(el) {
    this.elements.delete(el)
  }

  disconnect() {
    this.elements.clear()
    observers.delete(this)
  }
}

export const intersect = (isIntersecting = true) => {
  for (const observer of observers) {
    const entries = [
      ...observer.elements,
    ].map((target) => ({
      target,
      isIntersecting,
    }))
    if (entries.length > 0) {
      observer.callback(entries, observer)
    }
  }
}

export const observedCount = () => [
  ...observers,
].reduce((n, o) => n + o.elements.size, 0)

vi.stubGlobal("IntersectionObserver", MockIntersectionObserver)
