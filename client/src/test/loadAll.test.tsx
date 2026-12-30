import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import { api } from "../lib/api";
import { Home } from "../pages/Home";
import type { Contact } from "../lib/types";

// 230 fictional contacts; the first 5 load at once, so 225 remain (more than two pages of 100).
const all: Contact[] = Array.from({ length: 230 }, (_, i) => ({
  _id: `c${i + 1}`,
  name: `Person ${String(i + 1).padStart(3, "0")}`,
  email: `person${i + 1}@example.com`,
  phone: "555-0100",
  type: i % 2 === 0 ? "professional" : "personal",
}));

function mockPagedApi() {
  return vi.spyOn(api, "listContacts").mockImplementation(async (page) => {
    const limit = page?.limit ?? 20;
    const offset = page?.offset ?? 0;
    return { contacts: all.slice(offset, offset + limit), total: all.length, limit, offset };
  });
}

describe("CK-21 Load all remaining contacts", () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("sits next to Load more and loads the rest in pages of at most 100, then hides both buttons", async () => {
    const user = userEvent.setup();
    const spy = mockPagedApi();
    render(<Home />);
    await screen.findByText("Person 001");

    const loadAll = screen.getByRole("button", { name: "Load all (225 remaining)" });
    expect(screen.getByRole("button", { name: "Load more (225 remaining)" })).toBeInTheDocument();
    expect(screen.queryByText("Person 230")).not.toBeInTheDocument();

    await user.click(loadAll);
    await screen.findByText("Person 230");

    const calls = spy.mock.calls.slice(1).map(([p]) => p);
    expect(calls).toEqual([
      { limit: 100, offset: 5, q: "", type: "all" },
      { limit: 100, offset: 105, q: "", type: "all" },
      { limit: 100, offset: 205, q: "", type: "all" },
    ]);
    expect(screen.queryByRole("button", { name: /Load all/ })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /Load more/ })).not.toBeInTheDocument();
    expect(screen.getByText("230 of 230 contacts")).toBeInTheDocument();
    expect(screen.getAllByText(/^Person \d{3}$/)).toHaveLength(230);
  });

  it("lets the filters search contacts that were not loaded before", async () => {
    const user = userEvent.setup();
    mockPagedApi();
    render(<Home />);
    await screen.findByText("Person 001");
    await user.type(screen.getByRole("searchbox", { name: "Filter contacts" }), "Person 230");
    expect(screen.queryByText("Person 230")).not.toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Load all (225 remaining)" }));
    await screen.findByText("Person 230");
    expect(screen.queryByText("Person 001")).not.toBeInTheDocument();
  });

  it("shows Loading... and is disabled while busy", async () => {
    const user = userEvent.setup();
    let release: () => void = () => undefined;
    const gate = new Promise<void>((resolve) => {
      release = resolve;
    });
    vi.spyOn(api, "listContacts").mockImplementation(async (page) => {
      const limit = page?.limit ?? 20;
      const offset = page?.offset ?? 0;
      if (offset > 0) await gate;
      return { contacts: all.slice(offset, offset + limit), total: all.length, limit, offset };
    });
    render(<Home />);
    await screen.findByText("Person 001");
    await user.click(screen.getByRole("button", { name: "Load all (225 remaining)" }));

    const busy = await screen.findByRole("button", { name: "Loading..." });
    expect(busy).toBeDisabled();
    expect(screen.getByRole("button", { name: /Load more/ })).toBeDisabled();

    release();
    await screen.findByText("Person 230");
    await waitFor(() =>
      expect(screen.queryByRole("button", { name: "Loading..." })).not.toBeInTheDocument(),
    );
  });

  it("appends without duplicates when a page repeats an already loaded contact", async () => {
    const user = userEvent.setup();
    vi.spyOn(api, "listContacts").mockImplementation(async (page) => {
      const offset = page?.offset ?? 0;
      if (offset === 0) return { contacts: all.slice(0, 5), total: 8, limit: 5, offset };
      // Overlaps the last loaded contact (c5).
      return { contacts: all.slice(4, 8), total: 8, limit: 100, offset };
    });
    render(<Home />);
    await screen.findByText("Person 001");
    await user.click(screen.getByRole("button", { name: "Load all (3 remaining)" }));
    await screen.findByText("Person 008");
    expect(screen.getAllByText("Person 005")).toHaveLength(1);
    expect(screen.getAllByText(/^Person \d{3}$/)).toHaveLength(8);
  });

  it("is hidden when every contact is already loaded", async () => {
    vi.spyOn(api, "listContacts").mockResolvedValue({
      contacts: all.slice(0, 3),
      total: 3,
      limit: 5,
      offset: 0,
    });
    render(<Home />);
    await screen.findByText("Person 001");
    expect(screen.queryByRole("button", { name: /Load all/ })).not.toBeInTheDocument();
  });
});
