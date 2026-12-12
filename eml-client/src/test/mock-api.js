import {
  vi,
} from "vitest"

export const mockApi = (actual) => Object.fromEntries(Object.keys(actual)
  .map((name) => [
    name,
    vi.fn(),
  ]))

export const apiCalls = (api) => Object.entries(api)
  .flatMap(([
    name,
    fn,
  ]) => fn.mock.calls.map((args, index) => ({
    order: fn.mock.invocationCallOrder[index],
    call: [
      name,
      ...args,
    ],
  })),
  )
  .sort((a, b) => a.order - b.order)
  .map(({
    call,
  }) => call)
