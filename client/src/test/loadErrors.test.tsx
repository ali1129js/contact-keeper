/// <reference types="node" />
import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { api } from "../lib/api";
import { Home } from "../pages/Home";
import type { Contact, ContactPage } from "../lib/types";

const all: Contact[] = Array.from({ length: 230 }, (_, i) => ({
  _id: `c${i + 1}`,
  name: `Person ${String(i + 1).padStart(3, "0")}`,
  email: `person${i + 1}@example.com`,
  type: "personal",
}));

const detail = "Internal database failure details";
let server: Contact[];
let fail: (offset: number) => boolean;

function page(limit = 20, offset = 0): ContactPage {
  return { contacts: server.slice(offset, offset + limit), total: server.length, limit, offset };
}

function mockServer() {
  return vi.spyOn(api, "listContacts").mockImplementation(async (p) => {
    const offset = p?.offset ?? 0;
    if (fail(offset)) throw new Error(detail);
    return page(p?.limit, offset);
  });
}

const articles = () => screen.queryAllByRole("article").map((a) => a.getAttribute("aria-label") ?? "");
const retryButton = () => screen.getByRole("button", { name: "Retry" });

function deferred() {
  let resolve!: (value: ContactPage) => void;
  let reject!: (reason: Error) => void;
  const promise = new Promise<ContactPage>((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
}

let unhandled: unknown[];
function onUnhandled(reason: unknown) {
  unhandled.push(reason);
}

beforeEach(() => {
  server = [...all];
  fail = () => false;
  unhandled = [];
  process.on("unhandledRejection", onUnhandled);
});

afterEach(async () => {
  await new Promise((resolve) => setTimeout(resolve, 0));
  process.off("unhandledRejection", onUnhandled);
  vi.restoreAllMocks();
  expect(unhandled).toEqual([]);
  expect(screen.queryByText(detail)).not.toBeInTheDocument();
});

describe("CK-27 contact loading errors", () => {
  it("shows an error instead of an empty list and replaces the list on retry", async () => {
    const user = userEvent.setup();
    fail = () => true;
    const list = mockServer();
    const created: Contact = { _id: "new", name: "New Person", type: "personal" };
    vi.spyOn(api, "createContact").mockImplementation(async () => {
      server = [created, ...server];
      return created;
    });
    const { container } = render(<Home />);

    const alert = await screen.findByRole("alert");
    expect(alert).toHaveTextContent("Could not load contacts.");
    expect(screen.queryByText("No contacts yet. Add one!")).not.toBeInTheDocument();
    expect(container.querySelector(".list-count")).toBeNull();

    await user.type(screen.getByLabelText("Name"), "New Person");
    await user.click(screen.getByRole("button", { name: "Add contact" }));
    await screen.findByText("New Person");
    expect(container.querySelector(".list-count")).toBeNull();

    await user.click(retryButton());
    await waitFor(() => expect(list).toHaveBeenCalledTimes(2));
    expect(screen.getByRole("alert")).toHaveTextContent("Could not load contacts.");
    expect(await screen.findByRole("button", { name: "Retry" })).toBeEnabled();

    fail = () => false;
    await user.click(retryButton());
    await screen.findByText("Person 001");
    expect(list).toHaveBeenLastCalledWith({ limit: 5, offset: 0, q: "", type: "all" });
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
    expect(screen.getAllByRole("article")).toHaveLength(5);
    expect(screen.getAllByText("New Person")).toHaveLength(1);
    expect(screen.getByText("5 of 231 contacts")).toBeInTheDocument();
  });

  it.each([true, false])("after an initial retry keeps editing only if the contact is on the page (present: %s)", async (present) => {
    const user = userEvent.setup();
    fail = () => true;
    mockServer();
    const created: Contact = { _id: "new", name: "New Person", type: "personal" };
    vi.spyOn(api, "createContact").mockResolvedValue(created);
    render(<Home />);
    await screen.findByRole("alert");

    await user.type(screen.getByLabelText("Name"), "New Person");
    await user.click(screen.getByRole("button", { name: "Add contact" }));
    const card = await screen.findByRole("article", { name: "New Person" });
    await user.click(within(card).getByRole("button", { name: "Edit" }));
    await user.type(screen.getByLabelText("Phone"), "555");
    expect(screen.getByRole("heading", { name: "Edit contact" })).toBeInTheDocument();

    if (present) server = [created, ...server];
    fail = () => false;
    await user.click(retryButton());
    await screen.findByText("Person 001");
    if (present) {
      expect(screen.getByRole("heading", { name: "Edit contact" })).toBeInTheDocument();
      expect(screen.getByLabelText("Phone")).toHaveValue("555");
    } else {
      expect(screen.getByRole("heading", { name: "Add contact" })).toBeInTheDocument();
    }
  });

  it("shows the empty message after a successful empty load", async () => {
    server = [];
    mockServer();
    render(<Home />);
    expect(await screen.findByText("No contacts yet. Add one!")).toBeInTheDocument();
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
    expect(screen.getByText("0 of 0 contacts")).toBeInTheDocument();
  });

  it("shows the empty message when an initial retry returns no contacts", async () => {
    const user = userEvent.setup();
    server = [];
    fail = () => true;
    mockServer();
    render(<Home />);
    await screen.findByRole("alert");
    fail = () => false;
    await user.click(retryButton());
    expect(await screen.findByText("No contacts yet. Add one!")).toBeInTheDocument();
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
  });

  it("keeps displayed contacts when Load more fails and retries that page without duplicates", async () => {
    const user = userEvent.setup();
    fail = (offset) => offset > 0;
    const list = mockServer();
    render(<Home />);
    await screen.findByText("Person 001");
    const before = articles();

    await user.click(screen.getByRole("button", { name: /Load more/ }));
    expect(await screen.findByRole("alert")).toHaveTextContent("Could not load more contacts.");
    expect(articles()).toEqual(before);

    // A contact added meanwhile puts the displayed list ahead; retry uses the current count.
    const created: Contact = { _id: "new", name: "New Person", type: "personal" };
    vi.spyOn(api, "createContact").mockImplementation(async () => {
      server = [created, ...server];
      return created;
    });
    await user.type(screen.getByLabelText("Name"), "New Person");
    await user.click(screen.getByRole("button", { name: "Add contact" }));
    await screen.findByText("New Person");

    list.mockImplementation(async (p) => {
      const result = page(p?.limit, p?.offset);
      return { ...result, contacts: [server[1]!, ...result.contacts] };
    });
    await user.click(retryButton());
    await waitFor(() => expect(screen.queryByRole("alert")).not.toBeInTheDocument());
    expect(list).toHaveBeenLastCalledWith({ limit: 5, offset: 6, q: "", type: "all" });
    expect(screen.getAllByRole("article")).toHaveLength(11);
    expect(screen.getAllByText("Person 001")).toHaveLength(1);
    expect(screen.getByText("Person 010")).toBeInTheDocument();
  });

  it("retries Load all after a partial fetch and loads every remaining contact once", async () => {
    const user = userEvent.setup();
    fail = (offset) => offset === 105;
    const list = mockServer();
    render(<Home />);
    await screen.findByText("Person 001");
    const before = articles();

    await user.click(screen.getByRole("button", { name: /Load all/ }));
    expect(await screen.findByRole("alert")).toHaveTextContent("Could not load more contacts.");
    expect(list).toHaveBeenLastCalledWith({ limit: 100, offset: 105, q: "", type: "all" });
    expect(articles()).toEqual(before);

    fail = () => false;
    list.mockClear();
    await user.click(retryButton());
    await screen.findByText("Person 230");
    expect(list.mock.calls.map(([p]) => p)).toEqual([
      { limit: 100, offset: 5, q: "", type: "all" },
      { limit: 100, offset: 105, q: "", type: "all" },
      { limit: 100, offset: 205, q: "", type: "all" },
    ]);
    expect(screen.getAllByRole("article")).toHaveLength(230);
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /Load (more|all)/ })).not.toBeInTheDocument();
  });

  it.each(["more", "all", "initial"] as const)("prevents repeated retries for a failed %s load", async (kind) => {
    const user = userEvent.setup();
    fail = (offset) => kind === "initial" || offset > 0;
    const list = mockServer();
    render(<Home />);
    if (kind === "initial") {
      await screen.findByRole("alert");
    } else {
      await screen.findByText("Person 001");
      await user.click(screen.getByRole("button", { name: kind === "more" ? /Load more/ : /Load all/ }));
      await screen.findByRole("alert");
    }

    const pending = deferred();
    list.mockClear();
    list.mockImplementationOnce(() => pending.promise);
    fail = () => false;
    const button = retryButton();
    act(() => {
      fireEvent.click(button);
      fireEvent.click(button);
    });
    expect(list).toHaveBeenCalledTimes(1);
    const busy = screen.getByRole("button", { name: "Retrying..." });
    expect(busy).toBeDisabled();
    fireEvent.click(busy);
    if (kind !== "initial") {
      expect(document.querySelector(".load-more")).toBeDisabled();
      expect(document.querySelector(".load-all")).toBeDisabled();
    }
    expect(list).toHaveBeenCalledTimes(1);

    await act(async () => {
      pending.reject(new Error(detail));
    });
    await waitFor(() => expect(retryButton()).toBeEnabled());
    expect(screen.getByRole("alert")).not.toHaveTextContent(detail);
    expect(screen.queryByText(detail)).not.toBeInTheDocument();

    await user.click(retryButton());
    await waitFor(() => expect(screen.queryByRole("alert")).not.toBeInTheDocument());
  });
});
