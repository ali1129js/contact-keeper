import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { api } from "../lib/api";
import type { Contact } from "../lib/types";
import { ImportContactsButton } from "./ImportContactsButton";

beforeEach(() => {
  vi.restoreAllMocks();
});

describe("ImportContactsButton (CK-10)", () => {
  it("shows an alert on invalid JSON and never calls createContact", async () => {
    const createSpy = vi.spyOn(api, "createContact");
    const onImported = vi.fn();

    render(<ImportContactsButton onImported={onImported} loadExisting={async () => []} />);
    const input = screen.getByLabelText("Import contacts JSON") as HTMLInputElement;

    const bad = new File(["{not json"], "bad.json", { type: "application/json" });
    fireEvent.change(input, { target: { files: [bad] } });

    await waitFor(() => expect(screen.getByRole("alert")).toHaveTextContent(/not valid JSON/i));
    expect(createSpy).not.toHaveBeenCalled();
    expect(onImported).not.toHaveBeenCalled();
  });

  it("shows preview summary before saving, respects Cancel, and saves only valid non-duplicates on Confirm", async () => {
    const user = userEvent.setup();
    const created: Contact = {
      _id: "c-new",
      name: "Grace Hopper",
      email: "grace@example.com",
      type: "professional",
    };
    const createSpy = vi.spyOn(api, "createContact").mockResolvedValue(created);
    const onImported = vi.fn();

    render(
      <ImportContactsButton
        onImported={onImported}
        loadExisting={async () => [{ name: "Ada Lovelace", email: "ada@example.com" }]}
      />,
    );

    const payload = JSON.stringify({
      version: 1,
      exportedAt: "2026-12-22T12:00:00.000Z",
      contacts: [
        { name: "Ada Duplicate", email: "ADA@example.com", type: "professional" },
        { name: "Grace Hopper", email: "grace@example.com", type: "professional" },
        { name: "", email: "bad@example.com", type: "personal" },
      ],
    });

    const input = screen.getByLabelText("Import contacts JSON") as HTMLInputElement;
    fireEvent.change(input, {
      target: { files: [new File([payload], "contacts.json", { type: "application/json" })] },
    });

    const dialog = await screen.findByRole("dialog", { name: "Import contacts preview" });
    expect(dialog).toHaveTextContent("1 ready to import");
    expect(dialog).toHaveTextContent("1 duplicate skipped");
    expect(dialog).toHaveTextContent("1 invalid row");
    expect(createSpy).not.toHaveBeenCalled();

    // Cancel closes preview without saving
    await user.click(screen.getByRole("button", { name: "Cancel" }));
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    expect(createSpy).not.toHaveBeenCalled();

    // Upload again and confirm
    fireEvent.change(input, {
      target: { files: [new File([payload], "contacts.json", { type: "application/json" })] },
    });
    await screen.findByRole("dialog", { name: "Import contacts preview" });
    await user.click(screen.getByRole("button", { name: "Import 1 contact" }));

    await waitFor(() => expect(createSpy).toHaveBeenCalledTimes(1));
    expect(createSpy).toHaveBeenCalledWith({
      name: "Grace Hopper",
      email: "grace@example.com",
      type: "professional",
    });
    expect(onImported).toHaveBeenCalledWith([created]);
    await waitFor(() => expect(screen.getByRole("status")).toHaveTextContent("Imported 1 contact (2 skipped)."));
  });
});
