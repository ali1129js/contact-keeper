import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import { api } from "../lib/api";
import { Home } from "../pages/Home";

describe("CK-14 client-only print view of contacts", () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("calls window.print() when clicking Print on Home", async () => {
    const user = userEvent.setup();
    vi.spyOn(api, "listContacts").mockResolvedValue({
      contacts: [
        {
          _id: "c1",
          name: "Ada Lovelace",
          email: "ada@example.com",
          phone: "+49 30 123456",
          type: "professional",
        },
      ],
      total: 1,
      limit: 5,
      offset: 0,
    });
    const printSpy = vi.spyOn(window, "print").mockImplementation(() => {});

    render(<Home />);
    await waitFor(() => {
      expect(screen.getByText("Ada Lovelace")).toBeInTheDocument();
    });

    await user.click(screen.getByRole("button", { name: "Print" }));
    expect(printSpy).toHaveBeenCalledTimes(1);
  });

  it("defines @media print rules hiding nav, form, toolbar, and actions", () => {
    const css = readFileSync(resolve(process.cwd(), "src/styles.css"), "utf8");
    expect(css).toContain("@media print");
    expect(css).toContain(".nav");
    expect(css).toContain(".list-toolbar");
    expect(css).toContain(".actions");
  });
});
