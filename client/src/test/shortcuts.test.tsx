import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import { axe } from "vitest-axe";
import { api } from "../lib/api";
import { Home } from "../pages/Home";
import type { Contact } from "../lib/types";

const contacts: Contact[] = [
  { _id: "c1", name: "Ada Lovelace", email: "ada@example.com", phone: "555-0101", type: "professional" },
  { _id: "c2", name: "Bram Stone", email: "bram@example.com", phone: "555-0102", type: "personal" },
];

async function renderHome() {
  vi.spyOn(api, "listContacts").mockResolvedValue({ contacts, total: contacts.length, limit: 5, offset: 0 });
  render(<Home />);
  await screen.findByText("Ada Lovelace");
}

describe("CK-17 keyboard shortcuts on Home", () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("? opens the shortcuts help dialog listing ?, / and n, and Escape closes it", async () => {
    const user = userEvent.setup();
    await renderHome();
    expect(screen.queryByRole("dialog")).toBeNull();

    await user.keyboard("?");
    const dialog = await screen.findByRole("dialog", { name: "Keyboard shortcuts" });
    expect(dialog).toHaveAttribute("aria-modal", "true");
    for (const text of ["Show this shortcuts help", "Focus the contact filter", "Add a new contact"]) {
      expect(within(dialog).getByText(text)).toBeInTheDocument();
    }
    expect(within(dialog).getByRole("button", { name: "Close" })).toHaveFocus();

    await user.keyboard("{Escape}");
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
  });

  it("? toggles the help closed and the Close button closes it", async () => {
    const user = userEvent.setup();
    await renderHome();
    await user.keyboard("?");
    await screen.findByRole("dialog");
    await user.keyboard("?");
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());

    await user.click(screen.getByRole("button", { name: "Shortcuts" }));
    const dialog = await screen.findByRole("dialog", { name: "Keyboard shortcuts" });
    await user.click(within(dialog).getByRole("button", { name: "Close" }));
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
  });

  it("/ focuses the filter and typing there does not trigger shortcuts", async () => {
    const user = userEvent.setup();
    await renderHome();
    const filter = screen.getByLabelText("Filter contacts");
    await user.keyboard("/");
    expect(filter).toHaveFocus();
    expect(filter).toHaveValue("");

    await user.keyboard("n/?");
    expect(filter).toHaveValue("n/?");
    expect(screen.queryByRole("dialog")).toBeNull();
  });

  it("n focuses the Name field of the new-contact form", async () => {
    const user = userEvent.setup();
    await renderHome();
    await user.keyboard("n");
    expect(screen.getByLabelText("Name")).toHaveFocus();
    expect(screen.getByRole("heading", { name: "Add contact" })).toBeInTheDocument();
  });

  it("n leaves edit mode so the form is for a new contact", async () => {
    const user = userEvent.setup();
    await renderHome();
    await user.click(screen.getAllByRole("button", { name: /edit/i })[0]!);
    expect(screen.getByRole("heading", { name: "Edit contact" })).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Print" }));
    await user.keyboard("n");
    expect(screen.getByRole("heading", { name: "Add contact" })).toBeInTheDocument();
    expect(screen.getByLabelText("Name")).toHaveFocus();
    expect(screen.getByLabelText("Name")).toHaveValue("");
  });

  it("ignores shortcuts while the delete confirmation is open", async () => {
    const user = userEvent.setup();
    await renderHome();
    await user.click(screen.getAllByRole("button", { name: /delete/i })[0]!);
    await screen.findByRole("dialog", { name: "Delete contact?" });

    await user.keyboard("?");
    expect(screen.getByRole("dialog", { name: "Delete contact?" })).toBeInTheDocument();
    expect(screen.queryByRole("dialog", { name: "Keyboard shortcuts" })).toBeNull();
  });

  it("the shortcuts help dialog has no axe violations", async () => {
    const user = userEvent.setup();
    await renderHome();
    await user.keyboard("?");
    const dialog = await screen.findByRole("dialog", { name: "Keyboard shortcuts" });
    const results = await axe(dialog.parentElement as HTMLElement, { rules: { "color-contrast": { enabled: false } } });
    expect(results.violations).toEqual([]);
  });
});
