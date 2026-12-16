import {
  render,
  screen,
  waitFor,
} from "@testing-library/svelte"
import {
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from "vitest"

import * as api from "../api.js"
import {
  observedCount,
  setVisible,
} from "../test/intersection-observer.js"
import EmlList from "./EmlList.svelte"

vi.mock("../api.js", async (importOriginal) => {
  const {
    mockApi,
  } = await import("../test/mock-api.js")
  return mockApi(await importOriginal())
})

// n messages, newest first, one second apart, ending at `oldest`
const messages = (n, oldest = 1000, prefix = "m") => Array.from(
  {
    length: n,
  },
  (_, i) => ({
    Ok: {
      id: `${prefix}${i}`,
      subject: `Subject ${prefix}${i}`,
      timestamp: oldest + n - 1 - i,
      from: [],
      tags: [],
    },
  }),
)

// Like the backend: newest first, at most 25, honouring an upper date bound
const backend = (emls) => (query) => {
  const before = Number(query.match(/date:\.\.@(\d+)/)?.[1] ?? Infinity)
  return Promise.resolve(
    emls.filter((e) => e.Ok.timestamp <= before)
      .slice(0, 25),
  )
}

const queries = () => api.listEml.mock.calls.map(([
  query,
]) => query)

const renderList = (props = {}) => render(EmlList, {
  props: {
    query: "tag:inbox",
    ...props,
  },
})

beforeEach(() => {
  vi.resetAllMocks()
  setVisible(false)
})

describe("message list paging", () => {
  it("loads older pages while the end is in view, until there are no more", async () => {
    api.listEml.mockImplementation(backend(messages(60)))
    renderList()

    await screen.findByText("Subject m0")
    expect(queries())
      .toEqual([
        "tag:inbox",
      ])

    setVisible(true)

    await screen.findByText("Subject m59")
    await waitFor(() => expect(observedCount())
      .toBe(0))
    expect(screen.getAllByText(/^Subject /))
      .toHaveLength(60)
    expect(queries())
      .toEqual([
        "tag:inbox",
        "(tag:inbox) and date:..@1035",
        "(tag:inbox) and date:..@1011",
        "(tag:inbox) and date:..@1000",
      ])
  })

  it("stops on a full page with nothing new", async () => {
    api.listEml.mockImplementation(
      backend(
        messages(30)
          .map((e) => ({
            Ok: {
              ...e.Ok,
              timestamp: 1000,
            },
          })),
      ),
    )
    renderList()

    await screen.findByText("Subject m0")
    setVisible(true)

    await waitFor(() => expect(observedCount())
      .toBe(0))
    expect(screen.getAllByText(/^Subject /))
      .toHaveLength(25)
    expect(api.listEml)
      .toHaveBeenCalledTimes(2)
  })

  it("keeps the loaded extent on refresh, but not on a new query", async () => {
    api.listEml.mockImplementation(backend(messages(30)))
    const {
      rerender,
    } = renderList({
      refresh: 0,
    })

    await screen.findByText("Subject m0")
    setVisible(true)
    await screen.findByText("Subject m29")
    setVisible(false)

    api.listEml.mockClear()
    await rerender({
      refresh: 1,
    })
    await waitFor(() => expect(api.listEml)
      .toHaveBeenCalledTimes(2))
    expect(screen.getAllByText(/^Subject /))
      .toHaveLength(30)

    api.listEml.mockClear()
    await rerender({
      query: "tag:sent",
    })
    await waitFor(() => expect(screen.getAllByText(/^Subject /))
      .toHaveLength(25),
    )
    expect(queries())
      .toEqual([
        "tag:sent",
      ])
  })
})
