import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { ExportContactsButton } from "./ExportContactsButton";
import { api } from "../lib/api";
import { downloadJson } from "../lib/downloadJson";

vi.mock("../lib/api", () => ({
  api: { exportContacts: vi.fn() },
}));

vi.mock("../lib/downloadJson", () => ({
  downloadJson: vi.fn(),
}));

const payload = {
  version: 1 as const,
  exportedAt: "2026-11-29T10:00:00.000Z",
  contacts: [{ name: "Ada Quill", type: "professional" as const, createdAt: "2026-11-29T09:00:00.000Z", updatedAt: "2026-11-29T09:00:00.000Z" }],
};

describe("ExportContactsButton", () => {
  beforeEach(() => {
    vi.mocked(api.exportContacts).mockReset();
    vi.mocked(downloadJson).mockReset();
  });

  it("downloads the current user's export file", async () => {
    vi.mocked(api.exportContacts).mockResolvedValue(payload);
    render(<ExportContactsButton />);
    await userEvent.click(screen.getByRole("button", { name: "Export JSON" }));
    expect(api.exportContacts).toHaveBeenCalledTimes(1);
    expect(downloadJson).toHaveBeenCalledWith("contact-keeper-export.json", payload);
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
  });

  it("shows an error and does not download when the request fails", async () => {
    vi.mocked(api.exportContacts).mockRejectedValue(new Error("Not allowed"));
    render(<ExportContactsButton />);
    await userEvent.click(screen.getByRole("button", { name: "Export JSON" }));
    expect(downloadJson).not.toHaveBeenCalled();
    expect(screen.getByRole("alert")).toHaveTextContent("Not allowed");
  });
});
