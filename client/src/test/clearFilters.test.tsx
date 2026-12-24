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
  vi.spyOn(api, "listContacts").mockResolvedValue({ contacts, total: contacts.length, limit: 5, offset: 0 });
  render(<Home />);
  await screen.findByText("Ada Lovelace");
}

const clearButton = () => screen.queryByRole("button", { name: "Clear filters" });

describe("CK-20 Clear filters on Home", () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("is hidden when no filter is active, and stays hidden for whitespace-only text", async () => {
    const user = userEvent.setup();
    await renderHome();
    expect(clearButton()).toBeNull();
    await user.type(screen.getByRole("searchbox", { name: "Filter contacts" }), "   ");
    expect(clearButton()).toBeNull();
  });

  it("appears for the text filter, then resets the text, the count label and moves focus to the filter input", async () => {
    const user = userEvent.setup();
    await renderHome();
    const search = screen.getByRole("searchbox", { name: "Filter contacts" });
    await user.type(search, "cleo");
    const btn = screen.getByRole("button", { name: "Clear filters" });
    expect(btn.parentElement).toHaveClass("list-filter-row");
    expect(screen.getByText("1 match in 3 loaded (3 total)")).toBeInTheDocument();

    await user.click(btn);
    expect(search).toHaveValue("");
    expect(screen.getByRole("combobox", { name: "Filter by type" })).toHaveValue("all");
    expect(screen.getByText("3 of 3 contacts")).toBeInTheDocument();
    for (const name of ["Ada Lovelace", "Bram Stone", "Cleo Park"]) {
      expect(screen.getByText(name)).toBeInTheDocument();
    }
    expect(search).toHaveFocus();
    expect(clearButton()).toBeNull();
  });

  it("appears for the type filter alone and resets the type to All", async () => {
    const user = userEvent.setup();
    await renderHome();
    const select = screen.getByRole("combobox", { name: "Filter by type" });
    const search = screen.getByRole("searchbox", { name: "Filter contacts" });
    await user.selectOptions(select, "personal");
    expect(screen.queryByText("Ada Lovelace")).toBeNull();
    expect(screen.getByText("1 match in 3 loaded (3 total)")).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Clear filters" }));
    expect(select).toHaveValue("all");
    expect(search).toHaveValue("");
    expect(screen.getByText("3 of 3 contacts")).toBeInTheDocument();
    expect(screen.getByText("Ada Lovelace")).toBeInTheDocument();
    expect(search).toHaveFocus();
    expect(clearButton()).toBeNull();
  });

  it("resets both filters at once when both are active", async () => {
    const user = userEvent.setup();
    await renderHome();
    const select = screen.getByRole("combobox", { name: "Filter by type" });
    const search = screen.getByRole("searchbox", { name: "Filter contacts" });
    await user.type(search, "a");
    await user.selectOptions(select, "professional");
    await user.click(screen.getByRole("button", { name: "Clear filters" }));
    expect(select).toHaveValue("all");
    expect(search).toHaveValue("");
    expect(screen.getByText("Bram Stone")).toBeInTheDocument();
    expect(screen.getByText("3 of 3 contacts")).toBeInTheDocument();
    expect(search).toHaveFocus();
  });
});
