import { fireEvent, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { api } from "../lib/api";
import { Home } from "../pages/Home";
import type { Contact } from "../lib/types";

const contacts: Contact[] = [
  { _id: "c1", name: "Ada Demo", email: "ada@example.com", phone: "555-0101", type: "professional" },
  { _id: "c2", name: "Ben Sample", email: "ben@example.com", phone: "555-0102", type: "personal" },
];

function card(name: string) {
  return screen.getByRole("article", { name });
}

describe("CK-24 Escape cancels editing a contact", () => {
  beforeEach(() => {
    vi.spyOn(api, "listContacts").mockImplementation(async (page) => ({
      contacts,
      total: contacts.length,
      limit: page?.limit ?? 20,
      offset: page?.offset ?? 0,
    }));
  });
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("discards the edit, returns to add mode and focuses that contact's Edit button", async () => {
    const user = userEvent.setup();
    const update = vi.spyOn(api, "updateContact");
    const create = vi.spyOn(api, "createContact");
    render(<Home />);
    await screen.findByText("Ben Sample");
    const edit = within(card("Ben Sample")).getByRole("button", { name: "Edit" });
    await user.click(edit);
    await user.clear(screen.getByLabelText("Name"));
    await user.type(screen.getByLabelText("Name"), "Changed name");
    await user.click(screen.getByLabelText("Email"));
    await user.keyboard("{Escape}");

    expect(screen.getByRole("heading", { name: "Add contact" })).toBeInTheDocument();
    expect(screen.getByLabelText("Name")).toHaveValue("");
    expect(screen.getByLabelText("Email")).toHaveValue("");
    expect(edit).toHaveFocus();
    expect(update).not.toHaveBeenCalled();
    expect(create).not.toHaveBeenCalled();
    expect(card("Ben Sample")).toBeInTheDocument();

    await user.click(edit);
    expect(screen.getByLabelText("Name")).toHaveValue("Ben Sample");
    within(screen.getByRole("heading", { name: "Edit contact" }).closest("form")!)
      .getByRole("button", { name: "Cancel" })
      .focus();
    await user.keyboard("{Escape}");
    expect(screen.getByRole("heading", { name: "Add contact" })).toBeInTheDocument();
    expect(edit).toHaveFocus();
  });

  it("does nothing in add mode, including a duplicated contact", async () => {
    const user = userEvent.setup();
    render(<Home />);
    await screen.findByText("Ada Demo");
    const name = screen.getByLabelText("Name");
    await user.type(name, "New contact");
    await user.keyboard("{Escape}");
    expect(name).toHaveValue("New contact");
    expect(name).toHaveFocus();

    await user.click(within(card("Ada Demo")).getByRole("button", { name: "Duplicate Ada Demo" }));
    await user.keyboard("{Escape}");
    expect(screen.getByRole("heading", { name: "Add contact" })).toBeInTheDocument();
    expect(name).toHaveValue("Ada Demo");
    expect(name).toHaveFocus();
  });

  it("keeps editing when Escape is pressed outside the form", async () => {
    const user = userEvent.setup();
    render(<Home />);
    await screen.findByText("Ada Demo");
    const edit = within(card("Ada Demo")).getByRole("button", { name: "Edit" });
    await user.click(edit);
    await user.keyboard("{Escape}");
    expect(screen.getByRole("heading", { name: "Edit contact" })).toBeInTheDocument();
  });

  it.each(["confirm", "shortcuts"])("lets the open %s dialog handle Escape first", async (kind) => {
    const user = userEvent.setup();
    render(<Home />);
    await screen.findByText("Ada Demo");
    await user.click(within(card("Ada Demo")).getByRole("button", { name: "Edit" }));
    await user.type(screen.getByLabelText("Name"), " changed");
    if (kind === "confirm") {
      await user.click(within(card("Ben Sample")).getByRole("button", { name: "Delete" }));
    } else {
      await user.click(screen.getByRole("button", { name: "Shortcuts" }));
    }
    expect(screen.getByRole("dialog")).toBeInTheDocument();

    // Even if the event comes from the form, the open dialog takes priority.
    fireEvent.keyDown(screen.getByLabelText("Name"), { key: "Escape" });
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "Edit contact" })).toBeInTheDocument();
    expect(screen.getByLabelText("Name")).toHaveValue("Ada Demo changed");

    await user.click(screen.getByLabelText("Name"));
    await user.keyboard("{Escape}");
    expect(screen.getByRole("heading", { name: "Add contact" })).toBeInTheDocument();
    expect(within(card("Ada Demo")).getByRole("button", { name: "Edit" })).toHaveFocus();
  });
});
