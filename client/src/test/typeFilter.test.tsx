import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import { api } from "../lib/api";
import { Home } from "../pages/Home";
import type { Contact } from "../lib/types";

const contacts: Contact[] = [
  { _id: "c1", name: "Ada Lovelace", email: "ada@example.com", phone: "555-0101", type: "professional" },
  { _id: "c2", name: "Bram Stone", email: "bram@example.com", phone: "555-0102", type: "personal" },
  { _id: "c3", name: "Cleo Park", email: "cleo@example.com", phone: "555-0103", type: "professional" },
];

async function renderHome() {
  vi.spyOn(api, "listContacts").mockImplementation(async (page) => {
    const q = (page?.q ?? "").toLowerCase();
    const type = page?.type ?? "all";
    const hits = contacts.filter(
      (c) =>
        (type === "all" || c.type === type) &&
        (q === "" || [c.name, c.email, c.phone].some((v) => (v ?? "").toLowerCase().includes(q))),
    );
    return { contacts: hits, total: hits.length, limit: 5, offset: 0 };
  });
  render(<Home />);
  await screen.findByText("Ada Lovelace");
}

describe("CK-18 type filter on Home", () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("offers All, Personal and Professional next to the text filter and starts on All", async () => {
    await renderHome();
    const select = screen.getByRole("combobox", { name: "Filter by type" });
    expect(select).toHaveValue("all");
    expect(screen.getAllByRole("option").map((o) => o.textContent)).toEqual(["All", "Personal", "Professional"]);
    expect(select.parentElement).toContainElement(screen.getByRole("searchbox", { name: "Filter contacts" }));
  });

  it("narrows the list by type and combines with the text filter", async () => {
    const user = userEvent.setup();
    await renderHome();
    const select = screen.getByRole("combobox", { name: "Filter by type" });

    await user.selectOptions(select, "personal");
    expect(screen.getByText("Bram Stone")).toBeInTheDocument();
    expect(screen.queryByText("Ada Lovelace")).toBeNull();
    expect(screen.getByText("1 match across all contacts (1 loaded)")).toBeInTheDocument();

    await user.selectOptions(select, "professional");
    expect(screen.getByText("Ada Lovelace")).toBeInTheDocument();
    expect(screen.getByText("Cleo Park")).toBeInTheDocument();
    expect(screen.queryByText("Bram Stone")).toBeNull();

    await user.type(screen.getByRole("searchbox", { name: "Filter contacts" }), "cleo");
    expect(screen.queryByText("Ada Lovelace")).toBeNull();
    expect(screen.getByText("Cleo Park")).toBeInTheDocument();

    await user.selectOptions(select, "personal");
    expect(screen.getByText("No contacts match your filter.")).toBeInTheDocument();

    await user.clear(screen.getByRole("searchbox", { name: "Filter contacts" }));
    await user.selectOptions(select, "all");
    for (const name of ["Ada Lovelace", "Bram Stone", "Cleo Park"]) {
      expect(screen.getByText(name)).toBeInTheDocument();
    }
  });
});
