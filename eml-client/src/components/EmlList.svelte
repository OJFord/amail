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

  let emls = $state(null)
  let done = $state(false)
  let generation = 0

  // Fetch pages older than those `loaded` until there are at least `count`.
  // The date bound is inclusive so as not to miss messages sharing a second,
  // so drop any already loaded.
  const load = async (gen, loaded, count) => {
    let more
    do {
      const oldest = loaded.findLast((e) => e.Ok)?.Ok.timestamp
      const page = await api.listEml(
        oldest == null ? query : `(${query}) and date:..@${oldest}`,
      )
      if (gen != generation) {
        return
      }
      const seen = new Set(loaded.map((e) => e.Ok?.id))
      const fresh = page.filter((e) => !(e.Ok && seen.has(e.Ok.id)))
      loaded = loaded.concat(fresh)
      more = page.length == PAGE_SIZE && fresh.length > 0
    } while (more && loaded.length < count)
    emls = loaded
    done = !more
  }

  let lastQuery
  $effect(() => {
    void refresh
    // Refreshing the same query keeps as many messages as were loaded
    const count = query == lastQuery ? untrack(() => emls?.length ?? 0) : 0
    lastQuery = query
    load(++generation, [], count)
  })

  // Sentinel is re-created per page, and a new observer reports its initial
  // visibility, so this keeps loading while the end of the list is in view.
  const loadWhenVisible = (el) => {
    const observer = new IntersectionObserver(([
      entry,
    ]) => {
      if (entry.isIntersecting) {
        observer.disconnect()
        load(generation, emls, 0)
      }
    })
    observer.observe(el)
    return () => observer.disconnect()
  }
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
  {#if !done}
    {#key emls.length}
      <div {@attach loadWhenVisible} class="text-center p-2">
        <Spinner primary size="sm" />
      </div>
    {/key}
  {/if}
{/if}

<style scoped>
</style>
