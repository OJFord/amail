import {
  vi,
} from "vitest"

// jsdom has no IntersectionObserver; tests set whether observed elements are
// visible, and like the real thing new observers report it initially.
const observers = new Set()
let visible = false

const notify = (observer) => {
  const entries = [
    ...observer.elements,
  ].map((target) => ({
    target,
    isIntersecting: visible,
  }))
  if (entries.length > 0) {
    observer.callback(entries, observer)
  }
}

class MockIntersectionObserver {
  constructor(callback) {
    this.callback = callback
    this.elements = new Set()
    observers.add(this)
  }

  observe(el) {
    this.elements.add(el)
    queueMicrotask(() => notify(this))
  }

  disconnect() {
    this.elements.clear()
    observers.delete(this)
  }
}

export const setVisible = (isVisible) => {
  visible = isVisible
  observers.forEach(notify)
}

export const observedCount = () => [
  ...observers,
].reduce((n, o) => n + o.elements.size, 0)

vi.stubGlobal("IntersectionObserver", MockIntersectionObserver)
