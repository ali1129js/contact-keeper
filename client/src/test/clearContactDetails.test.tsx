import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import { api } from "../lib/api";
import { contactToVCard } from "../lib/contactVCard";
import { formatContactsCsv } from "../lib/exportContactsCsv";
import { Home } from "../pages/Home";
import type { Contact } from "../lib/types";

afterEach(() => {
  vi.restoreAllMocks();
});

describe("CK-25 clearing saved contact details", () => {
  it.each([
    { fields: ["Email"], email: false, phone: true },
    { fields: ["Phone"], email: true, phone: false },
    { fields: ["Email", "Phone"], email: false, phone: false },
  ])("sends cleared values and shows the updated contact: $fields", async ({ fields, email, phone }) => {
    const user = userEvent.setup();
    let stored: Contact = {
      _id: "c1",
      name: "Ada Demo",
      email: "ada@example.com",
      phone: "555-0101",
      type: "professional",
    };
    vi.spyOn(api, "listContacts").mockImplementation(async (page) => ({
      contacts: [stored],
      total: 1,
      limit: page?.limit ?? 20,
      offset: page?.offset ?? 0,
    }));
    const update = vi.spyOn(api, "updateContact").mockImplementation(async (_id, data) => {
      const next: Contact = { ...stored, name: data.name ?? stored.name };
      if (data.email === "") delete next.email;
      if (data.phone === "") delete next.phone;
      stored = next;
      return next;
    });

    render(<Home />);
    await screen.findByText("Ada Demo");
    const card = () => screen.getByRole("article", { name: "Ada Demo" });
    await user.click(within(card()).getByRole("button", { name: "Edit" }));
    for (const field of fields) await user.clear(screen.getByLabelText(field));
    await user.click(screen.getByRole("button", { name: "Update contact" }));

    await waitFor(() => expect(screen.getByRole("heading", { name: "Add contact" })).toBeInTheDocument());
    expect(update).toHaveBeenCalledWith("c1", {
      name: "Ada Demo",
      email: email ? "ada@example.com" : "",
      phone: phone ? "555-0101" : "",
      type: "professional",
    });
    expect(card().textContent?.includes("ada@example.com")).toBe(email);
    expect(card().textContent?.includes("555-0101")).toBe(phone);

    await user.click(within(card()).getByRole("button", { name: "Edit" }));
    expect(screen.getByLabelText("Email")).toHaveValue(email ? "ada@example.com" : "");
    expect(screen.getByLabelText("Phone")).toHaveValue(phone ? "555-0101" : "");

    const item = {
      name: stored.name,
      ...(stored.email ? { email: stored.email } : {}),
      ...(stored.phone ? { phone: stored.phone } : {}),
      type: stored.type,
      createdAt: "2026-12-27T10:00:00.000Z",
      updatedAt: "2026-12-27T10:00:00.000Z",
    };
    for (const output of [contactToVCard(stored), formatContactsCsv([item])]) {
      expect(output.includes("ada@example.com")).toBe(email);
      expect(output.includes("555-0101")).toBe(phone);
    }
  });
});
