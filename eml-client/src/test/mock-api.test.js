import {
  expect,
  it,
  vi,
} from "vitest"

import {
  apiCalls,
  mockApi,
} from "./mock-api.js"

it("records all mocked API calls in order and respects mock resets", () => {
  const api = mockApi({
    listTags: () => {},
    rmTag: () => {},
  })

  api.rmTag("id:one", "inbox")
  api.listTags()
  api.rmTag("id:two", "spam")

  /* eslint-disable array-bracket-newline, array-element-newline */
  // prettier-ignore
  expect(apiCalls(api))
    .toEqual([
      ["rmTag", "id:one", "inbox"],
      ["listTags"],
      ["rmTag", "id:two", "spam"],
    ])
  /* eslint-enable array-bracket-newline, array-element-newline */

  vi.resetAllMocks()
  expect(apiCalls(api))
    .toEqual([])
})
