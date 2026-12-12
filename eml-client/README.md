# Frontend tests

Run `yarn install --frozen-lockfile` and `yarn test` from this directory.
The component tests run in jsdom and mock the API module, so they do not
require Tauri or a mail database. Add interaction tests alongside components;
use `yarn vitest` for watch mode.

`apiCalls(api)` in `src/test/mock-api.js` collects all mocked API calls in
order as `[method, ...arguments]`, including calls to unexpected methods.
