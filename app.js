import { request, token, saveToken, clearToken } from "./api.js";

const $ = id => document.getElementById(id);
let registering = false;
// Refresh replaces this snapshot; successful creates may confirm additional IDs.
let knownIds = null;
let editing = null;

function element(tag, text, className) {
  const node = document.createElement(tag);
  node.textContent = text;
  if (className) node.className = className;
  return node;
}

function message(id, text, error = false) {
  $(id).textContent = text;
  $(id).classList.toggle("error", error);
}

// Serialize interactions; sign-out remains available outside the workspace.
async function run(region, output, label, action) {
  if ($(region).dataset.loading) return;
  const focus = document.activeElement;
  const controls = $(region).querySelectorAll("input, select, button");
  $(region).dataset.loading = "true";
  controls.forEach(control => { control.inert = true; });
  message(output, label);
  try {
    await action();
  } catch (error) {
    message(output, error.message, true);
  } finally {
    delete $(region).dataset.loading;
    controls.forEach(control => { control.inert = false; });
    if (document.activeElement === document.body && focus.isConnected) focus.focus({ preventScroll: true });
  }
}

function authMode(create) {
  registering = create;
  $("auth-title").textContent = $("authenticate").textContent = create ? "Create account" : "Sign in";
  $("switch").textContent = create ? "Back to sign in" : "Create an account";
  $("password").autocomplete = create ? "new-password" : "current-password";
  $("password").value = "";
  message("auth-msg", "");
}

$("switch").onclick = () => authMode(!registering);
$("auth").onsubmit = event => {
  event.preventDefault();
  const credentials = { username: $("username").value, password: $("password").value };
  const length = Array.from(credentials.password).length;
  if (length < 8 || length > 64) {
    message("auth-msg", "Password must contain 8–64 characters.", true);
    $("password").focus();
    return;
  }
  run("account", "auth-msg", registering ? "Registering…" : "Signing in…", async () => {
    if (registering) {
      const user = await request("/users", "POST", credentials);
      authMode(false);
      message("auth-msg", `Registration response: ${user.username} (ID ${user.id}). You can now sign in.`);
    } else {
      const session = await request("/login", "POST", credentials);
      if (typeof session.access_token !== "string" || !session.access_token) throw new Error("Missing access token in login response.");
      saveToken(session.access_token);
      $("password").value = "";
      openWorkspace();
    }
  });
};

$("logout").onclick = () => { clearToken(); location.reload(); };
window.addEventListener("sessionexpired", () => {
  sessionStorage.setItem("monitor-notice", "Session expired (401). Please sign in again.");
  location.reload();
}, { once: true });

function settings(item = null) {
  editing = item;
  $("settings").reset();
  $("url").readOnly = Boolean(item);
  $("url").value = item?.url ?? "";
  $("interval").value = item?.interval_seconds ?? 30;
  $("threshold").value = item?.failure_threshold ?? 3;
  $("settings-title").textContent = item ? `Edit URL #${item.id}` : "Add a URL";
  $("save").textContent = item ? "Save settings" : "Add URL";
  $("save").disabled = !item && (!knownIds || knownIds.size >= 20);
  $("cancel").hidden = !item;
  $("receipt").hidden = true;
  const reason = knownIds ? "Limit reached: 20 URLs." : "Refresh the URL list before adding a URL.";
  message("save-msg", $("save").disabled ? reason : "");
}

function urlCard(item) {
  const card = element("article", "", "endpoint");
  const head = element("div", "", "row");
  head.append(element("span", item.status, `badge ${item.status}`), element("strong", item.url));
  const edit = element("button", "Edit settings", "quiet");
  edit.onclick = () => { settings(item); $("interval").focus(); };
  head.append(edit);
  const values = element("dl", "");
  for (const [label, value] of [
    ["Interval", `${item.interval_seconds} s`], ["Failure threshold", item.failure_threshold],
    ["Last checked", item.last_checked_at ?? "No check yet"], ["Status code", item.last_status_code ?? "No HTTP code"],
    ["Consecutive failures", item.consecutive_failures]
  ]) {
    const pair = element("div", "");
    pair.append(element("dt", label), element("dd", value));
    values.append(pair);
  }
  card.append(head, values);
  return card;
}

function clearReports() {
  message("stats", "No report loaded.");
  message("alerts", "No report loaded.");
  message("report-msg", "");
}

function refresh() {
  return run("workspace", "list-msg", "Loading URLs…", async () => {
    const list = await request("/urls");
    const previous = $("selected").value;
    knownIds = new Set(list.map(item => item.id));
    $("list").replaceChildren(...list.map(urlCard));
    $("selected").replaceChildren(...list.map(item => new Option(`#${item.id} · ${item.url}`, item.id)));
    if (list.some(item => String(item.id) === previous)) $("selected").value = previous;
    $("selected").disabled = $("load").disabled = !list.length;
    clearReports();
    settings();
    message("list-msg", list.length ? `Last list response: ${list.length} of 20 URL slots in use.` : "Last list response: no URLs. Add your first endpoint below.");
  });
}

$("refresh").onclick = refresh;
$("cancel").onclick = () => { settings(); $("url").focus(); };
$("settings").onsubmit = event => {
  event.preventDefault();
  const body = { interval_seconds: $("interval").valueAsNumber, failure_threshold: $("threshold").valueAsNumber };
  if (!editing) {
    body.url = $("url").value;
    if (!URL.canParse(body.url) || !/^https?:\/\/[^/\s?#\\]+/.test(body.url) || /[\\\s<>"`{}|^]|%(?![\da-fA-F]{2})/.test(body.url)) {
      message("save-msg", "Enter an absolute HTTP or HTTPS URL with a host.", true);
      return;
    }
  } else {
    for (const key of Object.keys(body)) if (body[key] === editing[key]) delete body[key];
    if (!Object.keys(body).length) {
      message("save-msg", "Change the interval or threshold before saving.", true);
      return;
    }
  }
  $("receipt").hidden = true;
  run("workspace", "save-msg", "Sending settings…", async () => {
    const data = editing ? await request(`/urls/${editing.id}`, "PATCH", body) : await request("/urls", "POST", body);
    if (!editing) knownIds.add(data.id);
    settings();
    message("save-msg", `${$("save").disabled ? "Limit reached: 20 URLs. " : ""}Server response received. Refresh to see the current list.`);
    $("receipt").textContent = JSON.stringify(data, null, 2);
    $("receipt").hidden = false;
  });
};

function showStats(data) {
  const { date, url_id, total_checks, successful_checks, failed_checks } = data;
  $("stats").replaceChildren(element("strong", `${total_checks} total checks`),
    element("p", `URL #${url_id} · ${date} UTC`));
  for (const [name, count] of [["Successful", successful_checks], ["Failed", failed_checks]]) {
    const track = element("div", "", "track");
    const bar = element("div", "", name === "Successful" ? "good" : "bad");
    bar.style.width = `${total_checks ? 100 * count / total_checks : 0}%`;
    track.append(bar);
    $("stats").append(element("span", `${name}: ${count}`), track);
  }
  if (!total_checks) $("stats").append(element("p", "No completed checks on this UTC day."));
}

function showAlerts(items) {
  $("alerts").replaceChildren(...items.map(item => {
    const row = element("div", "", "alert");
    row.append(element("strong", item.created_at),
      element("div", `${item.failure_count} failures · threshold ${item.failure_threshold}`));
    return row;
  }));
  if (!items.length) $("alerts").textContent = "No alerts for this URL.";
}

$("reports").oninput = clearReports;
$("reports").onsubmit = event => {
  event.preventDefault();
  const path = `/urls/${$("selected").value}`;
  clearReports();
  run("workspace", "report-msg", "Loading statistics and alerts…", async () => {
    const results = await Promise.allSettled([
      request(`${path}/statistics?date=${$("day").value}`).then(showStats),
      request(`${path}/alerts`).then(showAlerts)
    ]);
    results.forEach((result, index) => {
      if (result.status === "rejected") message(index === 0 ? "stats" : "alerts", result.reason.message, true);
    });
    message("report-msg", "");
  });
};

for (const [form, output] of [["auth", "auth-msg"], ["settings", "save-msg"], ["reports", "report-msg"]]) {
  $(form).addEventListener("invalid", event => {
    const field = event.target;
    if (field === $(form).querySelector(":invalid")) {
      message(output, `${field.labels[0].textContent}: ${field.title || field.validationMessage}`, true);
    }
  }, true);
}

function openWorkspace() {
  $("account").hidden = true;
  $("workspace").hidden = $("logout").hidden = false;
  $("load").disabled = true;
  settings();
  $("day").value = new Date().toISOString().slice(0, 10);
  refresh();
}

if (token()) openWorkspace();
else message("auth-msg", sessionStorage.getItem("monitor-notice") || "");
sessionStorage.removeItem("monitor-notice");
