// Shared end-to-end setup: a fresh test database before each test, and a test fails if the
// browser console shows an error (success criterion 9).
import { test as base, expect, type APIRequestContext, type Page } from "@playwright/test";
import type { Activity, Contact, Deal, Organization } from "../frontend/src/lib/types";

export const API = "http://127.0.0.1:8100/api";

type Fixtures = { allowConsoleErrors: (pattern: RegExp) => void; api: Api };

// The console errors each test expects, kept by its page.
const allowedErrors = new WeakMap<Page, RegExp[]>();

export const test = base.extend<Fixtures>({
  allowConsoleErrors: async ({ page }, use) => use((pattern) => void allowedErrors.get(page)?.push(pattern)),
  api: async ({ request }, use) => use(new Api(request)),
  page: async ({ page, request }, use, testInfo) => {
    const allowed: RegExp[] = [];
    allowedErrors.set(page, allowed);
    const size = testInfo.tags.includes("@full") ? "full" : "demo";
    const reset = await request.post(`${API}/test/reset?size=${size}`, { timeout: 60_000 });
    expect(reset.ok()).toBe(true);
    const errors: string[] = [];
    page.on("console", (m) => m.type() === "error" && errors.push(m.text()));
    page.on("pageerror", (e) => errors.push(String(e)));
    await use(page);
    const unexpected = errors.filter((e) => !allowed.some((p) => p.test(e)));
    expect(unexpected, "errors in the browser console").toEqual([]);
  },
});
export { expect };

/** Records made straight through the API, to set up a test quickly. */
export class Api {
  constructor(private request: APIRequestContext) {}
  async get<T = unknown>(path: string): Promise<T> {
    const r = await this.request.get(`${API}${path}`);
    expect(r.ok(), await r.text()).toBe(true);
    return r.json();
  }
  async post<T = unknown>(path: string, data: object): Promise<T> {
    const r = await this.request.post(`${API}${path}`, { data });
    expect(r.ok(), await r.text()).toBe(true);
    return r.json();
  }
  org(name: string, extra: object = {}) {
    return this.post<Organization>("/organizations", { name, ...extra });
  }
  contact(org: { id: number }, name: string, extra: object = {}) {
    return this.post<Contact>("/contacts", { name, organization_id: org.id, ...extra });
  }
  deal(org: { id: number }, name: string, extra: object = {}) {
    return this.post<Deal>("/deals", { name, organization_id: org.id, value: 1_000_000, ...extra });
  }
  activity(body: object) {
    return this.post<Activity>("/activities", { type: "note", ...body });
  }
}

/** Today in the browser's (and the computer's) local time, as "YYYY-MM-DD". */
export function today(offsetDays = 0): string {
  const d = new Date();
  d.setDate(d.getDate() + offsetDays);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

/** Types in a table's search box and waits for the debounced search to reach the URL. */
export async function search(page: Page, placeholder: string, text: string) {
  await page.getByPlaceholder(placeholder).fill(text);
  await expect(page).toHaveURL(new RegExp(`[?&]q=${encodeURIComponent(text).replace(/%20/g, "(\\+|%20)")}`));
}

/** The names in a table's first column, in order. */
export async function firstColumn(page: Page, table: string): Promise<string[]> {
  const region = page.getByRole("region", { name: table });
  await expect(region).not.toHaveAttribute("aria-busy", "true");
  return region
    .locator("tbody tr td:first-child")
    .allInnerTexts()
    .then((t) => t.map((s) => s.split("\n")[0].trim()));
}

export async function rowMenu(page: Page, name: string, item: "Edit" | "Delete") {
  await page.getByRole("button", { name: `Actions for ${name}`, exact: true }).click();
  await page.getByRole("menuitem", { name: item }).click();
}
