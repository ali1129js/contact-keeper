import { cleanup, render } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { afterEach, describe, expect, it, vi } from "vitest";
import { axe } from "vitest-axe";
import { ConfirmDialog } from "../components/ConfirmDialog";
import { ContactFilter } from "../components/ContactFilter";
import { ContactForm } from "../components/ContactForm";
import { ContactItem } from "../components/ContactItem";
import { AuthProvider } from "../context/AuthContext";
import { AuthForm } from "../pages/AuthForm";

const AXE_OPTIONS = {
  rules: {
    "color-contrast": { enabled: false },
  },
};

const sampleContact = {
  _id: "1",
  name: "Ada Quill",
  email: "ada@example.com",
  phone: "555-0101",
  type: "professional" as const,
};

describe("CK-13 vitest-axe accessibility", () => {
  afterEach(() => {
    cleanup();
    localStorage.clear();
  });

  it("AuthForm (login & register) has no axe violations", async () => {
    for (const mode of ["login", "register"] as const) {
      const { container } = render(
        <MemoryRouter>
          <AuthProvider>
            <AuthForm mode={mode} />
          </AuthProvider>
        </MemoryRouter>,
      );
      const results = await axe(container, AXE_OPTIONS);
      expect(results.violations).toEqual([]);
      cleanup();
    }
  });

  it("ContactForm has no axe violations", async () => {
    const { container } = render(
      <ContactForm editing={null} onSubmit={vi.fn()} onCancel={vi.fn()} />,
    );
    const results = await axe(container, AXE_OPTIONS);
    expect(results.violations).toEqual([]);
  });

  it("ContactItem has no axe violations", async () => {
    const { container } = render(
      <ContactItem contact={sampleContact} onEdit={vi.fn()} onDelete={vi.fn()} onDuplicate={vi.fn()} />,
    );
    const results = await axe(container, AXE_OPTIONS);
    expect(results.violations).toEqual([]);
  });

  it("ContactFilter has no axe violations", async () => {
    const { container } = render(<ContactFilter value="" onChange={vi.fn()} />);
    const results = await axe(container, AXE_OPTIONS);
    expect(results.violations).toEqual([]);
  });

  it("ConfirmDialog has no axe violations", async () => {
    const { container } = render(
      <ConfirmDialog
        title="Delete contact?"
        message="This cannot be undone."
        confirmLabel="Delete contact"
        onConfirm={vi.fn()}
        onCancel={vi.fn()}
      />,
    );
    const results = await axe(container, AXE_OPTIONS);
    expect(results.violations).toEqual([]);
  });
});
