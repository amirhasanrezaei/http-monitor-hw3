# Relay — HTTP Monitoring Dashboard

A vanilla HTML, CSS and JavaScript frontend for the Internet Engineering assignment. It reads endpoint health, UTC daily statistics and alert history from the supplied `http-monitor.yaml` API. There is no build step, backend, monitoring loop or frontend sample dataset.

## Run locally

Use a modern browser, Node.js **24.18 or newer** with npm/npx (as specified in the assignment), and Python 3 for the static file server. The first `npx` run may need internet access to install Prism.

From the folder containing `http-monitor.yaml`, open two terminals:

1. Start the mock API:
   ```sh
   npx @stoplight/prism-cli mock http-monitor.yaml
   ```
   Prism listens at **http://localhost:4010**.
2. Serve the frontend:
   ```sh
   python -m http.server 5500 --bind 127.0.0.1
   ```
   On Windows, `py -m http.server 5500 --bind 127.0.0.1` also works. Visit **http://localhost:5500** rather than opening `index.html` via `file://`. If both servers are already running, just open the page.

To switch to the next assignment's backend, set `API_BASE_URL` in `config.js` to `http://localhost:8080`, reload and sign in. The API must allow the frontend origin, `Authorization` and `Content-Type` headers, and GET, POST and PATCH through CORS.

## Manual verification

Open the browser's Network panel to inspect request paths, JSON, headers and status codes.

1. Choose **Create an account**. Use a case-sensitive username of 3–32 ASCII letters, digits or underscores and a password of 8–64 characters. Check the returned username and ID (`POST /users`, 201). Sign in (`POST /login`, 200); the opaque token is kept in tab session storage. Reload to verify the session survives a page refresh.
2. Inspect **Monitored URLs** (`GET /urls`). Each entry shows its status, interval, threshold, last check, HTTP code and failure streak. A null check time is labeled “No check yet.” **Refresh** fetches a new list with the bearer header.
3. Add an HTTP(S) URL of at most 2048 characters. Try interval `29`, then `30`; try threshold `101`, then `0`. Invalid inputs should make no request. Inspect the JSON returned by `POST /urls` (201). Use **Edit settings** on a listed URL: only changed interval or threshold fields are sent to `PATCH /urls/{id}` (200). The address is read-only. Compare the returned JSON with the next refresh.
4. Select a listed URL and date, then **Load activity**. Check `GET /urls/{id}/statistics?date=YYYY-MM-DD` and `GET /urls/{id}/alerts`. Compare the displayed counts, bars, timestamps and thresholds to the responses. Statistics use the returned UTC date; alerts are not filtered by date.
5. Sign out and reload: the login form should remain visible. To exercise protected-session expiry in Chrome with Prism, sign back in and run the following in DevTools **on the frontend page**, then click **Refresh**. This temporary wrapper requests Prism's documented 401 example; the resulting reload removes the wrapper. Verify that sign-in is required again.
   ```js
   const originalFetch = window.fetch;
   window.fetch = (url, init) => originalFetch(url, {
     ...init, headers: { ...init.headers, Prefer: "code=401" }
   });
   ```
6. To check a network failure, stop Prism and refresh the URL list. Restart it and retry. The frontend distinguishes network errors from HTTP errors, including bad inputs, invalid credentials, missing URLs, conflicts (duplicate username or 20-URL quota), unsupported media types and server errors.

## Mock behavior and limits

Prism's default examples are stateless: it may accept different credentials, return a URL or date different from the one submitted, or return the same list after a successful write. The write receipt is the actual response; the URL list always comes from a separate GET. Adding requires a successful list load. The form counts distinct IDs confirmed by that list and subsequent create receipts until the next Refresh; the API remains authoritative. Static examples do not exercise every state, including empty lists, zero checks or real account ownership. The UI handles empty results but never generates them or computes alerts.

## Implementation and AI assistance

I used AI (OpenAI GPT-6.2) to assist with coding and learning concepts related to the project.
