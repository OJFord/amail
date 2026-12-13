import {
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/svelte"
import {
  tick,
} from "svelte"
import {
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from "vitest"

import * as api from "../api.js"
import {
  apiCalls,
} from "../test/mock-api.js"
import EmlList from "./EmlList.svelte"
import EmlListItem from "./EmlListItem.svelte"

vi.mock("../api.js", async (importOriginal) => {
  const {
    mockApi,
  } = await import("../test/mock-api.js")
  return mockApi(await importOriginal())
})

const message = (overrides = {}) => ({
  id: "message-1",
  subject: "Project update",
  timestamp: 1700000000,
  from: [
    {
      name: "Alice",
      address: "alice@example.test",
    },
  ],
  tags: [
    "inbox",
    "unread",
    "work",
  ],
  ...overrides,
})

beforeEach(() => {
  vi.resetAllMocks()
})

describe("message list", () => {
  it("shows unread subjects in bold and hides query tags", () => {
    render(EmlListItem, {
      props: {
        emlMeta: message(),
        hideTags: new Set([
          "inbox",
        ]),
      },
    })

    expect(screen.getByText("Project update").tagName)
      .toBe("STRONG")
    expect(screen.getByText("Alice"))
      .toBeTruthy()
    expect(screen.getByText("work"))
      .toBeTruthy()
    expect(screen.queryByText("inbox"))
      .toBeNull()
    expect(apiCalls(api))
      .toEqual([])
  })

  it("removes a tag from a message", async () => {
    api.rmTag.mockResolvedValue("tagsUpdated")
    const onTagsUpdated = vi.fn()
    const emlMeta = message()
    render(EmlListItem, {
      props: {
        emlMeta,
        hideTags: new Set(),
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

    await waitFor(() => expect(api.rmTag)
      .toHaveBeenCalledWith("id:message-1", "work"),
    )
    // prettier-ignore
    await waitFor(() => expect(onTagsUpdated)
      .toHaveBeenCalledTimes(1),
    )
    expect(onTagsUpdated.mock.calls[0][0].detail)
      .toEqual({
        tag: "work",
        action: "removed",
        query: "id:message-1",
      })
    // prettier-ignore
    expect(emlMeta.tags)
      .not.toContain("work")
  })

  it("removes a tag from an unselected row without selecting it", async () => {
    api.listEml.mockResolvedValue([
      {
        Ok: message(),
      },
      {
        Ok: message({
          id: "message-2",
          subject: "Another message",
        }),
      },
    ])
    api.rmTag.mockResolvedValue("tagsUpdated")
    const onTagsUpdated = vi.fn()
    render(EmlList, {
      props: {
        query: "tag:inbox",
        $$events: {
          tagsUpdated: onTagsUpdated,
        },
      },
    })

    const selectedRow = (await screen.findByText("Project update")).closest(
      "a",
    )
    const unselectedRow = screen.getByText("Another message")
      .closest("a")
    await fireEvent.click(selectedRow)
    expect(selectedRow.classList.contains("list-group-item-secondary"))
      .toBe(
        true,
      )
    expect(unselectedRow.classList.contains("list-group-item-secondary"))
      .toBe(
        false,
      )

    const click = new MouseEvent("click", {
      bubbles: true,
      cancelable: true,
    })
    await fireEvent(
      within(unselectedRow)
        .getByRole("button", {
          name: "Remove tag work",
        }),
      click,
    )

    expect(click.defaultPrevented)
      .toBe(true)
    expect(selectedRow.classList.contains("list-group-item-secondary"))
      .toBe(
        true,
      )
    expect(unselectedRow.classList.contains("list-group-item-secondary"))
      .toBe(
        false,
      )
    expect(api.rmTag)
      .toHaveBeenCalledOnce()
    expect(api.rmTag)
      .toHaveBeenCalledWith("id:message-2", "work")
    // prettier-ignore
    await waitFor(() => expect(onTagsUpdated)
      .toHaveBeenCalledTimes(1),
    )
    expect(onTagsUpdated.mock.calls[0][0].detail)
      .toEqual({
        tag: "work",
        action: "removed",
        query: "id:message-2",
      })
  })

  it("summarizes recipients of sent messages, including groups", () => {
    render(EmlListItem, {
      props: {
        emlMeta: message({
          tags: [
            "sent",
          ],
          to: [
            {
              name: "Team",
              members: [
                {
                  address: "bob@example.test",
                },
                {
                  name: "Carol",
                  address: "carol@example.test",
                },
              ],
            },
          ],
        }),
      },
    })

    expect(screen.getByText("bob@example.test & 1 others"))
      .toBeTruthy()
    expect(screen.getByText("Project update").tagName).not.toBe("STRONG")
    expect(apiCalls(api))
      .toEqual([])
  })

  it("loads the query, selects a message, shows parse errors, and reloads for a new query", async () => {
    api.listEml
      .mockResolvedValueOnce([
        {
          Ok: message(),
        },
        {
          Err: {
            id: "broken-message",
            within: "headers",
            reason: "invalid data",
          },
        },
      ])
      .mockResolvedValueOnce([])

    const {
      rerender,
    } = render(EmlList, {
      props: {
        query: "tag:inbox",
      },
    })

    const subject = await screen.findByText("Project update")
    expect(api.listEml)
      .toHaveBeenCalledWith("tag:inbox")
    expect(screen.getByText(/Parsing failed/).textContent)
      .toContain(
        "invalid data",
      )
    expect(screen.getByText("broken-message"))
      .toBeTruthy()

    const row = subject.closest("a")
    expect(within(row)
      .getByText("work"))
      .toBeTruthy()
    await fireEvent.click(row)
    await waitFor(() => expect(row.classList.contains("list-group-item-secondary"))
      .toBe(true),
    )

    await rerender({
      query: "tag:sent",
    })
    await waitFor(() => expect(api.listEml)
      .toHaveBeenLastCalledWith("tag:sent"),
    )
    await waitFor(() => expect(screen.queryByText("Project update"))
      .toBeNull(),
    )

    /* eslint-disable array-bracket-newline, array-element-newline */
    // prettier-ignore
    expect(apiCalls(api))
      .toEqual([
        ["listEml", "tag:inbox"],
        ["listEml", "tag:sent"],
      ])
    /* eslint-enable array-bracket-newline, array-element-newline */
  })

  it("ignores an older response after a newer refresh", async () => {
    let resolveOlder
    api.listEml
      .mockImplementationOnce(
        () => new Promise((resolve) => {
          resolveOlder = resolve
        }),
      )
      .mockResolvedValueOnce([
        {
          Ok: message({
            subject: "Latest result",
          }),
        },
      ])

    const {
      rerender,
    } = render(EmlList, {
      props: {
        query: "tag:inbox",
        refresh: 0,
      },
    })

    await waitFor(() => expect(api.listEml)
      .toHaveBeenCalledTimes(1))
    await rerender({
      refresh: 1,
    })
    expect(await screen.findByText("Latest result"))
      .toBeTruthy()
    resolveOlder([
      {
        Ok: message({
          subject: "Outdated result",
        }),
      },
    ])
    await Promise.resolve()
    await tick()
    expect(screen.queryByText("Outdated result"))
      .toBeNull()
    expect(screen.getByText("Latest result"))
      .toBeTruthy()
    expect(api.listEml)
      .toHaveBeenCalledTimes(2)
  })
})
