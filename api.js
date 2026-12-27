import { API_BASE_URL } from "./config.js";

const key = `http-monitor:${API_BASE_URL}:access_token`;
export const token = () => sessionStorage.getItem(key);
export const saveToken = value => sessionStorage.setItem(key, value);
export const clearToken = () => sessionStorage.removeItem(key);

export async function request(path, method = "GET", body) {
  const protectedRoute = path.startsWith("/urls");
  const headers = { Accept: "application/json" };
  if (protectedRoute) headers.Authorization = `Bearer ${token()}`;
  if (body) headers["Content-Type"] = "application/json";
  let response;
  try {
    response = await fetch(API_BASE_URL + path, {
      method, headers, body: JSON.stringify(body), cache: "no-store"
    });
  } catch {
    throw new Error(`Cannot reach ${API_BASE_URL}. Check the server address, connection and CORS settings.`);
  }
  if (protectedRoute && response.status === 401) {
    clearToken();
    window.dispatchEvent(new Event("sessionexpired"));
    throw new Error("Session expired. Sign in again.");
  }
  const data = await response.json().catch(() => null);
  const expected = method === "POST" && path !== "/login" ? 201 : 200;
  if (response.status !== expected) {
    const messages = {
      400: "Check the submitted values.", 401: "Invalid username or password.",
      404: "URL unavailable. Refresh your list.",
      409: path === "/users" ? "Username already exists." : "Limit reached: 20 URLs per user.",
      415: "The server expected a JSON request.", 500: "Server error. Try again."
    };
    throw new Error([`HTTP ${response.status}`, messages[response.status], data?.message].filter(Boolean).join(" · "));
  }
  if (data === null) throw new Error("The server did not return valid JSON.");
  return data;
}
