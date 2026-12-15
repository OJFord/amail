import {
  render,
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
import Eml from "./Eml.svelte"
import EmlListItem from "./EmlListItem.svelte"

const badge = vi.hoisted(() => ({
  events: null,
}))

vi.mock("../api.js", async (importOriginal) => {
  const {
    mockApi,
  } = await import("../test/mock-api.js")
  return mockApi(await importOriginal())
})

vi.mock("./TagBadges.svelte", () => ({
  default: (_anchor, props) => {
    badge.events = props.$$events
  },
}))

beforeEach(() => {
  vi.resetAllMocks()
  badge.events = null
  api.viewEml.mockResolvedValue({
    mimetype: "text/plain",
    content: "Message body",
    disposition: "Inline",
    is_cleaned_html: false,
    alternatives: [],
    extra: [],
  })
})

describe.each([
  [
    "reader",
    Eml,
  ],
  [
    "list item",
    EmlListItem,
  ],
])("%s tag updates", (_name, Component) => {
  it.each([
    {
      detail: {
        tag: "work",
        action: "removed",
        query: "id:message-1",
      },
      remaining: [],
    },
    {
      detail: {
        tag: "work",
        action: "added",
        query: "id:message-1",
      },
      remaining: [
        "work",
      ],
    },
    {
      detail: {
        tag: "work",
        action: "removed",
        query: "id:message-2",
      },
      remaining: [
        "work",
      ],
    },
    {
      detail: {
        tag: "work",
        action: "removed",
      },
      remaining: [
        "work",
      ],
    },
    {
      detail: {
        tag: "work",
      },
      remaining: [
        "work",
      ],
    },
    {
      detail: null,
      remaining: [
        "work",
      ],
    },
  ])(
    "only removes tags for a removal event: $detail",
    async ({
      detail, remaining,
    }) => {
      const emlMeta = {
        id: "message-1",
        subject: "Project update",
        timestamp: 1700000000,
        from: [],
        tags: [
          "work",
        ],
      }
      const onTagsUpdated = vi.fn()
      render(Component, {
        props: {
          emlMeta,
          $$events: {
            tagsUpdated: onTagsUpdated,
          },
        },
      })

      await waitFor(() => expect(badge.events).not.toBeNull())
      badge.events.tagsUpdated(
        new CustomEvent("tagsUpdated", {
          detail,
        }),
      )

      expect(emlMeta.tags)
        .toEqual(remaining)
      expect(onTagsUpdated)
        .toHaveBeenCalledOnce()
      expect(onTagsUpdated.mock.calls[0][0].detail)
        .toEqual(detail)
    },
  )

  it("forwards a pending removal after switching messages without changing the new message", async () => {
    const first = {
      id: "message-1",
      subject: "First",
      timestamp: 1700000000,
      from: [],
      tags: [
        "work",
      ],
    }
    const second = {
      ...first,
      id: "message-2",
      tags: [
        "work",
      ],
    }
    const onTagsUpdated = vi.fn()
    const {
      rerender,
    } = render(Component, {
      props: {
        emlMeta: first,
        $$events: {
          tagsUpdated: onTagsUpdated,
        },
      },
    })
    await waitFor(() => expect(badge.events).not.toBeNull())
    const pendingEvents = badge.events
    await rerender({
      emlMeta: second,
    })

    const detail = {
      tag: "work",
      action: "removed",
      query: "id:message-1",
    }
    pendingEvents.tagsUpdated(
      new CustomEvent("tagsUpdated", {
        detail,
      }),
    )

    expect(second.tags)
      .toEqual([
        "work",
      ])
    expect(onTagsUpdated)
      .toHaveBeenCalledOnce()
    expect(onTagsUpdated.mock.calls[0][0].detail)
      .toEqual(detail)
  })
})
