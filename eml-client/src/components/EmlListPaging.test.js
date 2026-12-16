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
  intersect,
  observedCount,
} from "../test/intersection-observer.js"
import EmlList from "./EmlList.svelte"

vi.mock("../api.js", async (importOriginal) => {
  const {
    mockApi,
  } = await import("../test/mock-api.js")
  return mockApi(await importOriginal())
})

const PAGE_SIZE = 25

// n messages, newest first, one second apart, ending at `oldest`
const messages = (n, oldest, prefix = "m") => Array.from(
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

beforeEach(() => {
  vi.resetAllMocks()
})

describe("message list paging", () => {
  it("loads older pages when scrolled to the bottom, until exhausted", async () => {
    const first = messages(PAGE_SIZE, 1000, "a")
    // Inclusive date bound repeats the oldest message of the previous page
    const second = [
      first.at(-1),
      ...messages(3, 900, "b"),
    ]
    api.listEml.mockResolvedValueOnce(first)
      .mockResolvedValueOnce(second)

    render(EmlList, {
      props: {
        query: "tag:inbox",
      },
    })

    await screen.findByText("Subject a0")
    expect(api.listEml)
      .toHaveBeenCalledTimes(1)
    expect(observedCount())
      .toBe(1)

    intersect()

    await screen.findByText("Subject b2")
    expect(api.listEml)
      .toHaveBeenLastCalledWith(
        "(tag:inbox) and date:..@1000",
      )
    expect(screen.getAllByText(`Subject a${PAGE_SIZE - 1}`))
      .toHaveLength(1)
    // Short page: nothing more to load, so the sentinel is gone
    await waitFor(() => expect(observedCount())
      .toBe(0))
    expect(api.listEml)
      .toHaveBeenCalledTimes(2)
  })

  it("keeps loading while the bottom stays in view", async () => {
    api.listEml
      .mockResolvedValueOnce(messages(PAGE_SIZE, 1000, "a"))
      .mockResolvedValueOnce(messages(PAGE_SIZE, 900, "b"))
      .mockResolvedValueOnce(messages(2, 800, "c"))

    render(EmlList, {
      props: {
        query: "tag:inbox",
      },
    })

    await screen.findByText("Subject a0")
    intersect()

    await screen.findByText("Subject c1")
    expect(api.listEml.mock.calls.map(([
      q,
    ]) => q))
      .toEqual([
        "tag:inbox",
        "(tag:inbox) and date:..@1000",
        "(tag:inbox) and date:..@900",
      ])
  })

  it("does not show a load sentinel for a short first page", async () => {
    api.listEml.mockResolvedValueOnce(messages(3, 1000))

    render(EmlList, {
      props: {
        query: "tag:inbox",
      },
    })

    await screen.findByText("Subject m0")
    expect(observedCount())
      .toBe(0)
  })

  it("steps past a second holding a whole page of messages", async () => {
    const sameSecond = (prefix) => messages(PAGE_SIZE, 0, prefix)
      .map((e) => ({
        Ok: {
          ...e.Ok,
          timestamp: 1000,
        },
      }))
    api.listEml
      .mockResolvedValueOnce(sameSecond("a"))
      .mockResolvedValueOnce(sameSecond("a"))
      .mockResolvedValueOnce(messages(1, 500, "b"))

    render(EmlList, {
      props: {
        query: "tag:inbox",
      },
    })

    await screen.findByText("Subject a0")
    intersect()

    await screen.findByText("Subject b0")
    expect(api.listEml)
      .toHaveBeenLastCalledWith("(tag:inbox) and date:..@999")
  })

  it("keeps the loaded extent on refresh, but not on a new query", async () => {
    const page1 = messages(PAGE_SIZE, 1000, "a")
    const page2 = messages(3, 900, "b")
    api.listEml.mockResolvedValueOnce(page1)
      .mockResolvedValueOnce(page2)

    const {
      rerender,
    } = render(EmlList, {
      props: {
        query: "tag:inbox",
        refresh: 0,
      },
    })

    await screen.findByText("Subject a0")
    intersect()
    await screen.findByText("Subject b2")

    api.listEml.mockReset()
    api.listEml.mockResolvedValueOnce(page1)
      .mockResolvedValueOnce(page2)
    await rerender({
      refresh: 1,
    })
    await waitFor(() => expect(api.listEml)
      .toHaveBeenCalledTimes(2))
    expect(api.listEml)
      .toHaveBeenLastCalledWith(
        "(tag:inbox) and date:..@1000",
      )
    expect(screen.getByText("Subject b2"))
      .toBeTruthy()

    api.listEml.mockReset()
    api.listEml.mockResolvedValueOnce(messages(PAGE_SIZE, 1000, "s"))
    await rerender({
      query: "tag:sent",
    })
    await screen.findByText("Subject s0")
    expect(api.listEml)
      .toHaveBeenCalledExactlyOnceWith("tag:sent")
  })
})
