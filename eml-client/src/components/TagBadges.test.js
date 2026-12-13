import {
  fireEvent,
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
import TagBadges from "./TagBadges.svelte"

vi.mock("../api.js", async (importOriginal) => {
  const {
    mockApi,
  } = await import("../test/mock-api.js")
  return mockApi(await importOriginal())
})

beforeEach(() => {
  vi.resetAllMocks()
})

describe("tag badges", () => {
  it("reports the original query when a pending removal completes after switching messages", async () => {
    let resolveRemoval
    api.rmTag.mockImplementation(
      () => new Promise((resolve) => {
        resolveRemoval = resolve
      }),
    )
    const onTagsUpdated = vi.fn()
    const {
      rerender,
    } = render(TagBadges, {
      props: {
        tags: [
          "work",
        ],
        query: "id:message-1",
        $$events: {
          tagsUpdated: onTagsUpdated,
        },
      },
    })

    await fireEvent.click(
      screen.getByRole("button", {
        name: "Remove tag work",
      }),
    )
    expect(api.rmTag)
      .toHaveBeenCalledWith("id:message-1", "work")
    await rerender({
      query: "id:message-2",
    })
    resolveRemoval()

    await waitFor(() => expect(onTagsUpdated)
      .toHaveBeenCalledOnce())
    expect(onTagsUpdated.mock.calls[0][0].detail)
      .toEqual({
        tag: "work",
        action: "removed",
        query: "id:message-1",
      })
  })

  it("offers tag removal", () => {
    render(TagBadges, {
      props: {
        tags: [
          "personal",
          "work",
        ],
        query: "id:message-1",
      },
    })

    for (const tag of [
      "personal",
      "work",
    ]) {
      expect(
        screen.getByRole("button", {
          name: `Remove tag ${tag}`,
        }),
      )
        .toBeTruthy()
    }
  })

  it("does not offer removal of special tags", () => {
    render(TagBadges, {
      props: {
        tags: [
          "inbox",
          "personal",
          "sent",
          "spam",
          "unread",
          "work",
        ],
        query: "id:message-1",
      },
    })

    for (const tag of [
      "inbox",
      "unread",
      "sent",
      "spam",
    ]) {
      expect(screen.getByText(tag))
        .toBeTruthy()
      expect(
        screen.queryByRole("button", {
          name: `Remove tag ${tag}`,
        }),
      )
        .toBeNull()
    }
  })

  it("does not offer removal without a message query", () => {
    render(TagBadges, {
      props: {
        tags: [
          "work",
        ],
      },
    })

    expect(
      screen.queryByRole("button", {
        name: "Remove tag work",
      }),
    )
      .toBeNull()
  })
})
