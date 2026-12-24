import { describe, expect, it } from "vitest";
import { filterByType } from "./contactTypeFilter";
import type { Contact } from "./types";

const contacts: Contact[] = [
  { _id: "c1", name: "Ada Lovelace", type: "professional" },
  { _id: "c2", name: "Bram Stone", type: "personal" },
  { _id: "c3", name: "Cleo Park", type: "professional" },
];

describe("filterByType (CK-18)", () => {
  it("returns every contact for all, as a new array", () => {
    const result = filterByType(contacts, "all");
    expect(result).toEqual(contacts);
    expect(result).not.toBe(contacts);
  });

  it("keeps only personal contacts", () => {
    expect(filterByType(contacts, "personal").map((c) => c.name)).toEqual(["Bram Stone"]);
  });

  it("keeps only professional contacts", () => {
    expect(filterByType(contacts, "professional").map((c) => c.name)).toEqual(["Ada Lovelace", "Cleo Park"]);
  });

  it("returns an empty list when nothing matches and does not mutate the input", () => {
    const onlyPersonal: Contact[] = [{ _id: "p", name: "Pia", type: "personal" }];
    expect(filterByType(onlyPersonal, "professional")).toEqual([]);
    expect(contacts).toHaveLength(3);
  });
});
