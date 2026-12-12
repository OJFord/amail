import {
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/svelte"
import {
  beforeEach,
  expect,
  it,
  vi,
} from "vitest"

import * as api from "./api.js"
import App from "./App.svelte"
import {
  apiCalls,
} from "./test/mock-api.js"

vi.mock("./api.js", async (importOriginal) => {
  const {
    mockApi,
  } = await import("./test/mock-api.js")
  return mockApi(await importOriginal())
})

const message = {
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
    "work",
  ],
}

const inboxQuery = "tag:inbox and not tag:spam"
const workQuery = "tag:work and tag:inbox and not tag:spam"
const inboxUnreadQuery = `${inboxQuery} and tag:unread`
const workUnreadQuery = `${workQuery} and tag:unread`

beforeEach(() => {
  vi.resetAllMocks()
  api.listTags.mockResolvedValue([
    "inbox",
    "work",
  ])
  api.tagList.mockResolvedValue([])
  api.countMatches.mockResolvedValue(1)
  api.listEml.mockResolvedValue([
    {
      Ok: message,
    },
  ])
  api.viewEml.mockResolvedValue({
    mimetype: "text/plain",
    content: "Message body",
    disposition: "Inline",
    is_cleaned_html: false,
    alternatives: [],
    extra: [],
  })
  api.rmTag.mockResolvedValue("tagsUpdated")
  api.applyTag.mockResolvedValue("tagsUpdated")
})

it("selects a message, marks it read, and refreshes the list after archiving", async () => {
  render(App)

  const listSubject = await screen.findByText("Project update")
  await fireEvent.click(listSubject.closest("a"))

  expect(await screen.findByText("Message body"))
    .toBeTruthy()
  await waitFor(() => expect(api.rmTag)
    .toHaveBeenCalledWith("id:message-1", "unread"),
  )
  await waitFor(() => expect(api.listEml)
    .toHaveBeenCalledWith("id:message-1"))

  await fireEvent.click(
    screen.getByRole("button", {
      name: "Archive",
    }),
  )
  await waitFor(() => expect(api.listTags.mock.calls)
    .toHaveLength(3))

  /* eslint-disable array-bracket-newline, array-element-newline */
  // prettier-ignore
  await waitFor(() => {
    expect(apiCalls(api))
      .toEqual([
        ["listTags"],
        ["tagList"],
        ["listEml", inboxQuery],
        ["countMatches", inboxUnreadQuery],
        ["countMatches", workQuery],
        ["countMatches", workUnreadQuery],
        ["viewEml", "message-1"],
        ["rmTag", "id:message-1", "unread"],
        ["listEml", inboxQuery],
        ["listTags"],
        ["listEml", "id:message-1"],
        ["countMatches", workQuery],
        ["countMatches", inboxUnreadQuery],
        ["countMatches", workUnreadQuery],
        ["rmTag", "id:message-1", "inbox"],
        ["listTags"],
        ["listEml", "id:message-1"],
        ["countMatches", workQuery],
        ["countMatches", inboxUnreadQuery],
        ["listEml", inboxQuery],
        ["countMatches", workUnreadQuery],
      ])
  })
  /* eslint-enable array-bracket-newline, array-element-newline */
})

it("updates unread counts and hides tags with no matching messages", async () => {
  let workTotal = 1
  let workUnread = 3
  api.countMatches.mockImplementation((query) => Promise.resolve(
    query === workQuery
      ? workTotal
      : query === workUnreadQuery
        ? workUnread
        : 1,
  ),
  )

  render(App)

  const workLink = (
    await screen.findByRole("heading", {
      name: "work",
    })
  ).closest("a")
  expect(within(workLink)
    .getByText("3"))
    .toBeTruthy()

  workUnread = 2
  await fireEvent.click(
    (await screen.findByText("Project update")).closest("a"),
  )
  await waitFor(() => expect(
    within(
      screen
        .getByRole("heading", {
          name: "work",
        })
        .closest("a"),
    )
      .getByText("2"),
  )
    .toBeTruthy(),
  )

  workTotal = 0
  await fireEvent.click(
    await screen.findByRole("button", {
      name: "Archive",
    }),
  )
  await waitFor(() => expect(
    screen.queryByRole("heading", {
      name: "work",
    }),
  )
    .toBeNull(),
  )
  expect(
    api.countMatches.mock.calls.filter(([
      query,
    ]) => query === workUnreadQuery),
  )
    .toHaveLength(2)
})

it("keeps the selected row mounted while its list refresh is pending", async () => {
  let resolveRefresh
  let inboxCalls = 0
  api.listEml.mockImplementation((query) => {
    if (query === inboxQuery && ++inboxCalls === 2) {
      return new Promise((resolve) => {
        resolveRefresh = resolve
      })
    }
    return Promise.resolve([
      {
        Ok: message,
      },
    ])
  })

  render(App)

  const row = (await screen.findByText("Project update")).closest("a")
  const scrollContainer = row.closest(".scroll")
  scrollContainer.scrollTop = 42
  row.focus()
  await fireEvent.click(row)

  await waitFor(() => expect(inboxCalls)
    .toBe(2))
  expect(within(scrollContainer)
    .getByText("Project update")
    .closest("a"))
    .toBe(
      row,
    )
  expect(document.activeElement)
    .toBe(row)
  expect(scrollContainer.scrollTop)
    .toBe(42)

  resolveRefresh([
    {
      Ok: {
        ...message,
        subject: "Updated project",
      },
    },
  ])
  expect(await screen.findByText("Updated project"))
    .toBeTruthy()
  expect(screen.getByText("Updated project")
    .closest("a"))
    .toBe(row)
  expect(document.activeElement)
    .toBe(row)
  expect(scrollContainer.scrollTop)
    .toBe(42)
})

it("selects a tag query and lets the user enter a search query", async () => {
  render(App)

  await fireEvent.click(
    await screen.findByRole("heading", {
      name: "work",
    }),
  )
  await waitFor(() => expect(api.listEml)
    .toHaveBeenCalledWith(
      "tag:work and tag:inbox and not tag:spam",
    ),
  )

  await fireEvent.input(screen.getByRole("searchbox"), {
    target: {
      value: "from:alice",
    },
  })
  await waitFor(() => expect(api.listEml)
    .toHaveBeenCalledWith("from:alice"))

  /* eslint-disable array-bracket-newline, array-element-newline */
  // prettier-ignore
  expect(apiCalls(api))
    .toEqual([
      ["listTags"],
      ["tagList"],
      ["listEml", inboxQuery],
      ["countMatches", inboxUnreadQuery],
      ["countMatches", workQuery],
      ["countMatches", workUnreadQuery],
      ["listEml", workQuery],
      ["listEml", "from:alice"],
    ])
  /* eslint-enable array-bracket-newline, array-element-newline */
})
