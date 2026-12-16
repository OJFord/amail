<script>
  import {
    createEventDispatcher,
    untrack,
  } from "svelte"
  import {
    ListGroup,
    ListGroupItem,
    Spinner,
  } from "@sveltestrap/sveltestrap"

  import * as api from "../api.js"
  import EmlListItem from "./EmlListItem.svelte"

  /**
   * @typedef {Object} Props
   * @property {any} [emlSelected]
   * @property {any} [hideTags]
   * @property {any} query
   * @property {number} [refresh]
   */

  /** @type {Props} */
  let {
    emlSelected = $bindable(null),
    hideTags = new Set(),
    query,
    refresh = 0,
    //
  } = $props()

  const dispatch = createEventDispatcher()

  // Must match the backend's fixed result limit (notmuch-more/src/query.rs)
  const PAGE_SIZE = 25

  const emlId = (emlMeta) => emlMeta.Ok?.id ?? emlMeta.Err?.id

  /*
   * Fetch the page following `loaded` (newest first), by restricting the query
   * to messages no newer than the oldest loaded so far. The date bound is
   * inclusive (to not miss messages sharing that second), so already loaded
   * messages are filtered out; if a whole page shares that second, step past it.
   */
  const fetchPage = async (loaded) => {
    const oldest = loaded.findLast((e) => e.Ok)?.Ok.timestamp
    if (oldest == null) {
      const page = await api.listEml(query)
      return {
        page,
        exhausted: page.length < PAGE_SIZE,
      }
    }

    const seen = new Set(loaded.map(emlId))
    for (const before of [
      oldest,
      oldest - 1,
    ]) {
      const result = await api.listEml(`(${query}) and date:..@${before}`)
      const page = result.filter(
        (e) => emlId(e) == null || !seen.has(emlId(e)),
      )
      if (page.length > 0 || result.length < PAGE_SIZE) {
        return {
          page,
          exhausted: result.length < PAGE_SIZE,
        }
      }
    }
    return {
      page: [],
      exhausted: true,
    }
  }

  let emls = $state(null)
  let exhausted = $state(false)
  let loading = $state(false)
  let generation = 0

  const load = async (gen, loaded, minCount) => {
    let more
    do {
      const next = await fetchPage(loaded)
      if (gen != generation) {
        return
      }
      loaded = loaded.concat(next.page)
      more = !next.exhausted
    } while (more && loaded.length < minCount)
    emls = loaded
    exhausted = !more
  }

  const loadMore = () => {
    if (loading || exhausted || emls == null) {
      return
    }
    const gen = generation
    loading = true
    load(gen, emls, 0)
      .finally(() => {
        if (gen == generation) {
          loading = false
        }
      })
  }

  let lastQuery
  $effect(() => {
    void refresh
    // On refresh of the same query keep however many messages were loaded,
    // so the list doesn't collapse back to the first page.
    const minCount = query === lastQuery ? untrack(() => emls?.length ?? 0) : 0
    lastQuery = query
    const gen = ++generation
    loading = true
    exhausted = false
    load(gen, [], minCount)
      .finally(() => {
        if (gen == generation) {
          loading = false
        }
      })
  })

  const scrollParent = (el) => {
    for (let p = el.parentElement; p; p = p.parentElement) {
      if (/(auto|scroll)/.test(getComputedStyle(p).overflowY)) {
        return p
      }
    }
    return null
  }

  let sentinel = $state()
  let sentinelVisible = $state(false)
  $effect(() => {
    // A new observer reports the sentinel's initial visibility itself
    sentinelVisible = false
    if (!sentinel) {
      return
    }
    const observer = new IntersectionObserver(
      (entries) => {
        sentinelVisible = entries.at(-1).isIntersecting
      },
      {
        root: scrollParent(sentinel),
        rootMargin: "0px 0px 400px 0px",
      },
    )
    observer.observe(sentinel)
    return () => observer.disconnect()
  })

  // Also re-checked after each load, in case the list still doesn't fill the view
  $effect(() => {
    if (sentinelVisible && !loading && !exhausted) {
      untrack(loadMore)
    }
  })
</script>

{#if emls == null}
  <Spinner primary />
{:else}
  <ListGroup flush>
    {#each emls as emlMeta}
      <ListGroupItem
        tag="a"
        href="#"
        on:click={() => (emlSelected = emlMeta.Ok)}
        color={emlMeta.Err
          ? "warning"
          : emlSelected && emlSelected.id == emlMeta.Ok.id
            ? "secondary"
            : ""}
      >
        {#if emlMeta.Ok}
          <EmlListItem
            emlMeta={emlMeta.Ok}
            {hideTags}
            on:tagsUpdated={(event) => dispatch("tagsUpdated", event.detail)}
          />
        {:else}
          <div>
            {#if emlMeta.Err.id}
              <h4>{emlMeta.Err.id}</h4>
            {/if}
            <span>
              Parsing failed
              {#if emlMeta.Err.within}
                in {emlMeta.Err.within}
              {/if}
              - {emlMeta.Err.reason}
            </span>
          </div>
        {/if}
      </ListGroupItem>
    {/each}
  </ListGroup>
  {#if !exhausted}
    <div bind:this={sentinel} class="text-center p-2">
      {#if loading}
        <Spinner primary size="sm" />
      {/if}
    </div>
  {/if}
{/if}

<style scoped>
</style>
