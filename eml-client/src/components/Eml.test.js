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
import {
  apiCalls,
} from "../test/mock-api.js"
import Eml from "./Eml.svelte"

vi.mock("../api.js", async (importOriginal) => {
  const {
    mockApi,
  } = await import("../test/mock-api.js")
  return mockApi(await importOriginal())
})

const message = (tags) => ({
  id: "message-1",
  subject: "Project update",
  timestamp: 1700000000,
  from: [
    {
      name: "Alice",
      address: "alice@example.test",
    },
  ],
  tags,
})

const body = {
  mimetype: "text/plain",
  content: "Message body",
  disposition: "Inline",
  is_cleaned_html: false,
  alternatives: [],
  extra: [],
}

beforeEach(() => {
  vi.resetAllMocks()
  api.viewEml.mockResolvedValue(body)
  api.rmTag.mockResolvedValue("tagsUpdated")
  api.applyTag.mockResolvedValue("tagsUpdated")
})

describe("message reader", () => {
  it("loads the message and displays its tags and body", async () => {
    render(Eml, {
      props: {
        emlMeta: message([
          "inbox",
          "work",
        ]),
      },
    })

    expect(await screen.findByText("Message body"))
      .toBeTruthy()
    expect(screen.getByText("Project update"))
      .toBeTruthy()
    expect(screen.getByText("work"))
      .toBeTruthy()
    expect(
      screen.getByRole("button", {
        name: "Archive",
      }),
    )
      .toBeTruthy()

    /* eslint-disable array-bracket-newline, array-element-newline */
    // prettier-ignore
    expect(apiCalls(api))
      .toEqual([["viewEml", "message-1"]])
    /* eslint-enable array-bracket-newline, array-element-newline */
  })

  it.each([
    {
      tags: [
        "inbox",
      ],
      button: "Archive",
      method: "rmTag",
      tag: "inbox",
    },
    {
      tags: [],
      button: "Unarchive",
      method: "applyTag",
      tag: "inbox",
    },
    {
      tags: [],
      button: "Spam",
      method: "applyTag",
      tag: "spam",
    },
    {
      tags: [
        "spam",
      ],
      button: "Not spam",
      method: "rmTag",
      tag: "spam",
    },
  ])(
    "$button updates the message tag and notifies the parent",
    async ({
      tags, button, method, tag,
    }) => {
      const onTagsUpdated = vi.fn()
      render(Eml, {
        props: {
          emlMeta: message(tags),
          $$events: {
            tagsUpdated: onTagsUpdated,
          },
        },
      })

      await fireEvent.click(
        await screen.findByRole("button", {
          name: button,
        }),
      )
      await waitFor(() => expect(onTagsUpdated)
        .toHaveBeenCalledTimes(1))

      /* eslint-disable array-bracket-newline, array-element-newline */
      // prettier-ignore
      expect(apiCalls(api))
        .toEqual([
          ["viewEml", "message-1"],
          [method, "id:message-1", tag],
        ])
      /* eslint-enable array-bracket-newline, array-element-newline */
    },
  )
})
