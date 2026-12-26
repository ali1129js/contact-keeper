import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import { api } from "../lib/api";
import { Home } from "../pages/Home";
import type { Contact } from "../lib/types";

const contacts: Contact[] = [
  { _id: "c1", name: "Ada Demo", email: "ada@example.com", phone: "555-0101", type: "professional" },
  { _id: "c2", name: "Ben Sample", email: "ben@example.com", phone: "555-0102", type: "personal" },
];

function mockList() {
  vi.spyOn(api, "listContacts").mockImplementation(async (page) => ({
    contacts,
    total: contacts.length,
    limit: page?.limit ?? 20,
    offset: page?.offset ?? 0,
  }));
}

function field(label: string): HTMLInputElement {
  return screen.getByLabelText(label) as HTMLInputElement;
}

describe("CK-23 duplicate a contact into the add form", () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("fills the add form with the contact, stays in add mode and focuses the name", async () => {
    const user = userEvent.setup();
    mockList();
    const update = vi.spyOn(api, "updateContact");
    render(<Home />);
    await screen.findByText("Ada Demo");

    const card = screen.getByRole("article", { name: "Ada Demo" });
    await user.click(within(card).getByRole("button", { name: "Duplicate Ada Demo" }));

    expect(screen.getByRole("heading", { name: "Add contact" })).toBeInTheDocument();
    expect(screen.queryByRole("heading", { name: "Edit contact" })).not.toBeInTheDocument();
    expect(field("Name").value).toBe("Ada Demo");
    expect(field("Email").value).toBe("ada@example.com");
    expect(field("Phone").value).toBe("555-0101");
    expect(screen.getByRole("radio", { name: "professional" })).toBeChecked();
    expect(field("Name")).toHaveFocus();
    expect(update).not.toHaveBeenCalled();
  });

  it("saving the duplicate creates a second contact and leaves the original unchanged", async () => {
    const user = userEvent.setup();
    mockList();
    const create = vi
      .spyOn(api, "createContact")
      .mockImplementation(async (data) => ({ _id: "c3", ...data }) as Contact);
    const update = vi.spyOn(api, "updateContact");
    render(<Home />);
    await screen.findByText("Ada Demo");

    const card = screen.getByRole("article", { name: "Ada Demo" });
    await user.click(within(card).getByRole("button", { name: "Duplicate Ada Demo" }));
    await user.clear(field("Name"));
    await user.type(field("Name"), "Ada Demo (copy)");
    await user.click(screen.getByRole("button", { name: "Add contact" }));

    expect(create).toHaveBeenCalledTimes(1);
    expect(create.mock.calls[0]?.[0]).toMatchObject({
      name: "Ada Demo (copy)",
      email: "ada@example.com",
      phone: "555-0101",
      type: "professional",
    });
    expect(update).not.toHaveBeenCalled();
    expect(await screen.findByText("Ada Demo (copy)")).toBeInTheDocument();
    expect(screen.getByRole("article", { name: "Ada Demo" })).toBeInTheDocument();
    expect(field("Name").value).toBe("");
  });

  it("switches from edit mode back to add mode when duplicating", async () => {
    const user = userEvent.setup();
    mockList();
    render(<Home />);
    await screen.findByText("Ada Demo");

    const ben = screen.getByRole("article", { name: "Ben Sample" });
    await user.click(within(ben).getByRole("button", { name: "Edit" }));
    expect(screen.getByRole("heading", { name: "Edit contact" })).toBeInTheDocument();

    const ada = screen.getByRole("article", { name: "Ada Demo" });
    await user.click(within(ada).getByRole("button", { name: "Duplicate Ada Demo" }));
    expect(screen.getByRole("heading", { name: "Add contact" })).toBeInTheDocument();
    expect(field("Name").value).toBe("Ada Demo");
    expect(field("Name")).toHaveFocus();
  });
});
