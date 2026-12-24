import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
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

describe("Copy as Markdown", () => {
  it("copies visible contacts as a Markdown table and announces polite status", async () => {
    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, "clipboard", {
      value: { writeText },
      configurable: true,
    });

    const visible = [
      { name: "Ada | Ops", email: "ada@example.com", phone: "555-0100", type: "professional" as const },
    ];
    render(<ExportContactsButton visibleContacts={visible} />);

    const btn = screen.getByRole("button", { name: "Copy as Markdown" });
    fireEvent.click(btn);

    await waitFor(() => {
      expect(writeText).toHaveBeenCalledTimes(1);
    });
    expect(writeText.mock.calls[0]?.[0]).toContain("| Ada \\| Ops | ada@example.com | 555-0100 | professional |");
    expect(screen.getByRole("status")).toHaveTextContent("Copied visible contacts as Markdown");
  });

  it("disables Copy as Markdown when no contacts are visible", () => {
    render(<ExportContactsButton visibleContacts={[]} />);
    expect(screen.getByRole("button", { name: "Copy as Markdown" })).toBeDisabled();
  });
});

describe("Download .md (CK-19)", () => {
  function stubDownload() {
    const click = vi.fn();
    vi.stubGlobal("URL", {
      createObjectURL: vi.fn(() => "blob:visible-md"),
      revokeObjectURL: vi.fn(),
    });
    const create = document.createElement.bind(document);
    const created: HTMLAnchorElement[] = [];
    vi.spyOn(document, "createElement").mockImplementation((tag: string) => {
      const el = create(tag);
      if (tag === "a") {
        el.click = click;
        created.push(el as HTMLAnchorElement);
      }
      return el;
    });
    return { click, created };
  }

  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  it("sits next to Copy as Markdown and downloads the visible contacts as contact-keeper-visible.md", async () => {
    const { click, created } = stubDownload();
    const visible = [
      { name: "Ada | Ops", email: "ada@example.com", phone: "555-0100", type: "professional" as const },
    ];
    render(<ExportContactsButton visibleContacts={visible} />);

    const copy = screen.getByRole("button", { name: "Copy as Markdown" });
    const download = screen.getByRole("button", { name: "Download .md" });
    expect(copy.nextElementSibling).toBe(download);

    fireEvent.click(download);

    expect(click).toHaveBeenCalledTimes(1);
    expect(created[0]?.download).toBe("contact-keeper-visible.md");
    const blob = vi.mocked(URL.createObjectURL).mock.calls[0]?.[0] as Blob;
    expect(await blob.text()).toContain("| Ada \\| Ops | ada@example.com | 555-0100 | professional |");
    expect(screen.getByRole("status")).toHaveTextContent("Downloaded visible contacts as Markdown");
  });

  it("is disabled when no contacts are shown", () => {
    render(<ExportContactsButton visibleContacts={[]} />);
    expect(screen.getByRole("button", { name: "Download .md" })).toBeDisabled();
  });
});
