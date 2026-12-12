import {
  render,
  screen,
} from "@testing-library/svelte"
import {
  describe,
  expect,
  it,
} from "vitest"

import TagBadges from "./TagBadges.svelte"

describe("tag badges", () => {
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
