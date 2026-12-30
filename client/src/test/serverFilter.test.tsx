import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import { api } from "../lib/api";
import { Home } from "../pages/Home";
import type { Contact } from "../lib/types";

// 12 fictional contacts. "Old Match" is the oldest, so it is not on the first page of 5.
const all: Contact[] = [
  ...Array.from({ length: 11 }, (_, i) => ({
    _id: `c${i + 1}`,
    name: `Person ${i + 1}`,
    email: `person${i + 1}@example.com`,
    phone: "555-0100",
    type: (i % 3 === 0 ? "personal" : "professional") as Contact["type"],
  })),
  { _id: "old", name: "Old Match", email: "old@example.com", phone: "555-0199", type: "personal" },
];

type Page = { limit?: number; offset?: number; q?: string; type?: string };

function apply(page?: Page) {
  const q = (page?.q ?? "").toLowerCase();
  const type = page?.type ?? "all";
  const hits = all.filter(
    (c) =>
      (type === "all" || c.type === type) &&
      (q === "" || [c.name, c.email, c.phone].some((v) => (v ?? "").toLowerCase().includes(q))),
  );
  const offset = page?.offset ?? 0;
  const limit = page?.limit ?? 20;
  return { contacts: hits.slice(offset, offset + limit), total: hits.length, limit, offset };
}

describe("CK-29 server-side filters on Home", () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("sends the debounced text and type to the server and finds a match beyond the first page", async () => {
    const user = userEvent.setup();
    const list = vi.spyOn(api, "listContacts").mockImplementation(async (page) => apply(page));
    render(<Home />);
    await screen.findByText("Person 1");
    expect(screen.queryByText("Old Match")).toBeNull();

    await user.type(screen.getByRole("searchbox", { name: "Filter contacts" }), "old match");
    expect(await screen.findByText("Old Match")).toBeInTheDocument();
    expect(list).toHaveBeenCalledWith(expect.objectContaining({ q: "old match", offset: 0 }));
    expect(screen.getByText("1 match across all contacts (1 loaded)")).toBeInTheDocument();

    await user.clear(screen.getByRole("searchbox", { name: "Filter contacts" }));
    await user.selectOptions(screen.getByRole("combobox", { name: "Filter by type" }), "personal");
    await waitFor(() =>
      expect(list).toHaveBeenLastCalledWith(expect.objectContaining({ q: "", type: "personal", offset: 0 })),
    );
    expect(await screen.findByText("Old Match")).toBeInTheDocument();
  });

  it("ignores a response that arrives after a newer filter request", async () => {
    const user = userEvent.setup();
    let releaseSlow: (() => void) | undefined;
    vi.spyOn(api, "listContacts").mockImplementation(async (page) => {
      if (page?.type === "professional") {
        await new Promise<void>((resolve) => {
          releaseSlow = resolve;
        });
      }
      return apply(page);
    });
    render(<Home />);
    await screen.findByText("Person 1");
    const select = screen.getByRole("combobox", { name: "Filter by type" });
    await user.selectOptions(select, "professional");
    await user.selectOptions(select, "personal");
    expect(await screen.findByText("Old Match")).toBeInTheDocument();
    releaseSlow?.();
    await new Promise((r) => setTimeout(r, 20));
    expect(screen.getByText("Old Match")).toBeInTheDocument();
    expect(screen.queryByText("Person 2")).toBeNull();
  });

  it("clearing the filters asks the server for the unfiltered first page again", async () => {
    const user = userEvent.setup();
    const list = vi.spyOn(api, "listContacts").mockImplementation(async (page) => apply(page));
    render(<Home />);
    await screen.findByText("Person 1");
    await user.selectOptions(screen.getByRole("combobox", { name: "Filter by type" }), "personal");
    await screen.findByText("Old Match");
    await user.click(screen.getByRole("button", { name: "Clear filters" }));
    await waitFor(() =>
      expect(list).toHaveBeenLastCalledWith(expect.objectContaining({ q: "", type: "all", offset: 0 })),
    );
    expect(await screen.findByText("5 of 12 contacts")).toBeInTheDocument();
  });
});
