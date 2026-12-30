import request from "supertest";
import { beforeEach, describe, expect, it } from "vitest";
import { contactExportSchema } from "../src/schemas.js";
import { Contact } from "../src/models/Contact.js";
import { DEMO_CONTACTS, DEMO_USER, seed } from "../src/scripts/seed.js";
import { app, useTestDb } from "./setup.js";

useTestDb();

async function tokenFor(email: string): Promise<string> {
  const res = await request(app).post("/api/auth/register").send({ name: "Owner", email, password: "password-123" });
  return res.body.token as string;
}

describe("contacts API", () => {
  let token: string;
  const auth = () => ({ Authorization: `Bearer ${token}` });

  beforeEach(async () => {
    token = await tokenFor("owner@example.com");
  });

  it("requires authentication", async () => {
    expect((await request(app).get("/api/contacts")).status).toBe(401);
  });

  it("creates, lists, updates and deletes a contact", async () => {
    const created = await request(app)
      .post("/api/contacts")
      .set(auth())
      .send({ name: "Ada Quill", email: "ada@example.com", phone: "555-0101", type: "professional" });
    expect(created.status).toBe(201);
    const id = created.body._id as string;

    const list = await request(app).get("/api/contacts").set(auth());
    expect(list.body.contacts).toHaveLength(1);
    expect(list.body.total).toBe(1);
    expect(list.body.limit).toBe(20);
    expect(list.body.offset).toBe(0);

    const updated = await request(app).put(`/api/contacts/${id}`).set(auth()).send({ phone: "555-0199" });
    expect(updated.status).toBe(200);
    expect(updated.body.phone).toBe("555-0199");
    expect(updated.body.name).toBe("Ada Quill");

    const del = await request(app).delete(`/api/contacts/${id}`).set(auth());
    expect(del.status).toBe(200);
    expect((await request(app).get("/api/contacts").set(auth())).body.contacts).toHaveLength(0);
    expect((await request(app).get("/api/contacts").set(auth())).body.total).toBe(0);
  });

  it("keeps the existing type when a partial update only sends the name", async () => {
    const created = await request(app)
      .post("/api/contacts")
      .set(auth())
      .send({ name: "Cleo Marigold", type: "professional" });
    expect(created.status).toBe(201);
    expect(created.body.type).toBe("professional");

    const updated = await request(app)
      .put(`/api/contacts/${created.body._id}`)
      .set(auth())
      .send({ name: "Cleo M." });
    expect(updated.status).toBe(200);
    expect(updated.body.name).toBe("Cleo M.");
    expect(updated.body.type).toBe("professional");

    const changed = await request(app)
      .put(`/api/contacts/${created.body._id}`)
      .set(auth())
      .send({ type: "personal" });
    expect(changed.status).toBe(200);
    expect(changed.body.type).toBe("personal");
    expect(changed.body.name).toBe("Cleo M.");
  });

  it("defaults type to personal and accepts an empty email", async () => {
    const res = await request(app).post("/api/contacts").set(auth()).send({ name: "Bram", email: "" });
    expect(res.status).toBe(201);
    expect(res.body.type).toBe("personal");
    expect(res.body.email).toBeUndefined();
  });

  it("validates contact input", async () => {
    const res = await request(app).post("/api/contacts").set(auth()).send({ name: "", email: "bad", type: "family" });
    expect(res.status).toBe(400);
    expect(res.body.errors.length).toBeGreaterThanOrEqual(3);
  });

  it("isolates contacts between users", async () => {
    const created = await request(app).post("/api/contacts").set(auth()).send({ name: "Private Person" });
    const other = await tokenFor("other@example.com");
    const otherAuth = { Authorization: `Bearer ${other}` };
    expect((await request(app).get("/api/contacts").set(otherAuth)).body.contacts).toHaveLength(0);
    expect((await request(app).get("/api/contacts").set(otherAuth)).body.total).toBe(0);
    expect((await request(app).put(`/api/contacts/${created.body._id}`).set(otherAuth).send({ name: "x" })).status).toBe(404);
    expect((await request(app).delete(`/api/contacts/${created.body._id}`).set(otherAuth)).status).toBe(404);
  });

  it("returns 404 for unknown or malformed ids", async () => {
    expect((await request(app).delete("/api/contacts/not-an-id").set(auth())).status).toBe(404);
    expect((await request(app).delete("/api/contacts/64b7f0000000000000000000").set(auth())).status).toBe(404);
  });

  it("returns an empty page when the user has no contacts", async () => {
    const res = await request(app).get("/api/contacts").set(auth());
    expect(res.status).toBe(200);
    expect(res.body).toEqual({ contacts: [], total: 0, limit: 20, offset: 0 });
  });

  it("pages contacts with limit and offset", async () => {
    for (let i = 1; i <= 3; i += 1) {
      const res = await request(app).post("/api/contacts").set(auth()).send({ name: `Person ${i}` });
      expect(res.status).toBe(201);
    }
    const first = await request(app).get("/api/contacts?limit=2&offset=0").set(auth());
    expect(first.status).toBe(200);
    expect(first.body.total).toBe(3);
    expect(first.body.limit).toBe(2);
    expect(first.body.offset).toBe(0);
    expect(first.body.contacts).toHaveLength(2);
    // Newest first: Person 3, then Person 2 on page one.
    expect(first.body.contacts.map((c: { name: string }) => c.name)).toEqual(["Person 3", "Person 2"]);

    const second = await request(app).get("/api/contacts?limit=2&offset=2").set(auth());
    expect(second.status).toBe(200);
    expect(second.body.total).toBe(3);
    expect(second.body.offset).toBe(2);
    expect(second.body.contacts.map((c: { name: string }) => c.name)).toEqual(["Person 1"]);
  });

  it("rejects a bad limit or offset", async () => {
    expect((await request(app).get("/api/contacts?limit=0").set(auth())).status).toBe(400);
    expect((await request(app).get("/api/contacts?limit=101").set(auth())).status).toBe(400);
    expect((await request(app).get("/api/contacts?offset=-1").set(auth())).status).toBe(400);
    expect((await request(app).get("/api/contacts?limit=abc").set(auth())).status).toBe(400);
  });

  it("exports only the caller's contacts as a versioned JSON file", async () => {
    await request(app).post("/api/contacts").set(auth()).send({
      name: "Ada Quill",
      email: "ada@example.com",
      phone: "555-0101",
      type: "professional",
    });
    await request(app).post("/api/contacts").set(auth()).send({ name: "Bram" });

    const other = await tokenFor("other@example.com");
    const otherAuth = { Authorization: `Bearer ${other}` };
    await request(app).post("/api/contacts").set(otherAuth).send({ name: "Private Other" });

    const exported = await request(app).get("/api/contacts/export").set(auth());
    expect(exported.status).toBe(200);
    expect(exported.headers["content-disposition"]).toBe('attachment; filename="contact-keeper-export.json"');
    const parsed = contactExportSchema.parse(exported.body);
    expect(parsed.version).toBe(1);
    expect(parsed.contacts.map((c) => c.name)).toEqual(["Bram", "Ada Quill"]);
    expect(parsed.contacts[1]).toMatchObject({
      name: "Ada Quill",
      email: "ada@example.com",
      phone: "555-0101",
      type: "professional",
    });
    expect(parsed.contacts.some((c) => c.name === "Private Other")).toBe(false);
    expect(JSON.stringify(parsed)).not.toContain("other@example.com");
    expect(JSON.stringify(parsed)).not.toMatch(/"user"/);

    const otherExport = await request(app).get("/api/contacts/export").set(otherAuth);
    expect(otherExport.status).toBe(200);
    const otherParsed = contactExportSchema.parse(otherExport.body);
    expect(otherParsed.contacts.map((c) => c.name)).toEqual(["Private Other"]);
    expect(otherParsed.contacts.some((c) => c.name === "Ada Quill" || c.name === "Bram")).toBe(false);
  });

  it("requires authentication to export and still matches the schema when empty", async () => {
    expect((await request(app).get("/api/contacts/export")).status).toBe(401);
    const empty = await request(app).get("/api/contacts/export").set(auth());
    expect(empty.status).toBe(200);
    const parsed = contactExportSchema.parse(empty.body);
    expect(parsed.contacts).toEqual([]);
  });

  it("does not change contacts or trigger a demo reset when exporting", async () => {
    await seed(4);
    const login = await request(app).post("/api/auth/login").send({ email: DEMO_USER.email, password: DEMO_USER.password });
    const demoAuth = { Authorization: `Bearer ${login.body.token}` };
    const before = await request(app).get("/api/contacts?limit=100").set(demoAuth);
    const beforeCount = await Contact.countDocuments();
    const beforeNames = before.body.contacts.map((c: { name: string }) => c.name);

    const exported = await request(app).get("/api/contacts/export").set(demoAuth);
    expect(exported.status).toBe(200);
    expect(contactExportSchema.parse(exported.body).contacts.map((c) => c.name)).toEqual(beforeNames);

    const after = await request(app).get("/api/contacts?limit=100").set(demoAuth);
    expect(after.body.contacts.map((c: { name: string }) => c.name)).toEqual(beforeNames);
    expect(after.body.total).toBe(DEMO_CONTACTS.length);
    expect(await Contact.countDocuments()).toBe(beforeCount);
  });

  describe("CK-25 clearing email or phone", () => {
    async function create() {
      const res = await request(app)
        .post("/api/contacts")
        .set(auth())
        .send({ name: "Ada Quill", email: "ada@example.com", phone: "555-0101", type: "professional" });
      expect(res.status).toBe(201);
      return res.body._id as string;
    }

    it.each([
      { patch: { email: "" }, email: false, phone: true },
      { patch: { phone: "" }, email: true, phone: false },
      { patch: { email: "   ", phone: "  " }, email: false, phone: false },
      { patch: { email: "", phone: "" }, email: false, phone: false },
    ])("removes cleared fields with $patch", async ({ patch, email, phone }) => {
      const id = await create();
      const res = await request(app)
        .put("/api/contacts/" + id)
        .set(auth())
        .send({ ...patch, name: "Ada Updated" });
      expect(res.status).toBe(200);
      expect("email" in res.body).toBe(email);
      expect("phone" in res.body).toBe(phone);
      expect(res.body.name).toBe("Ada Updated");
      const stored = await Contact.collection.findOne({ name: "Ada Updated" });
      expect(stored).not.toBeNull();
      expect(stored !== null && "email" in stored).toBe(email);
      expect(stored !== null && "phone" in stored).toBe(phone);
      expect(stored?.type).toBe("professional");
      const exported = await request(app).get("/api/contacts/export").set(auth());
      expect("email" in exported.body.contacts[0]).toBe(email);
      expect("phone" in exported.body.contacts[0]).toBe(phone);
    });

    it("keeps omitted fields and updates non-empty values", async () => {
      const id = await create();
      const partial = await request(app).put("/api/contacts/" + id).set(auth()).send({ name: "Ada Quill" });
      expect(partial.status).toBe(200);
      expect(partial.body.email).toBe("ada@example.com");
      expect(partial.body.phone).toBe("555-0101");
      const empty = await request(app).put("/api/contacts/" + id).set(auth()).send({});
      expect(empty.status).toBe(200);
      expect(empty.body.email).toBe("ada@example.com");
      const changed = await request(app)
        .put("/api/contacts/" + id)
        .set(auth())
        .send({ email: " NEW@example.com ", phone: " 555-0202 " });
      expect(changed.status).toBe(200);
      expect(changed.body.email).toBe("new@example.com");
      expect(changed.body.phone).toBe("555-0202");
    });

    it("rejects an invalid email without changing anything", async () => {
      const id = await create();
      const before = await Contact.findById(id).lean();
      const res = await request(app)
        .put("/api/contacts/" + id)
        .set(auth())
        .send({ email: "not-an-email", phone: "", name: "Changed" });
      expect(res.status).toBe(400);
      expect(await Contact.findById(id).lean()).toEqual(before);
    });

    it("does not let another user clear a contact", async () => {
      const id = await create();
      const other = await tokenFor("other@example.com");
      const before = await Contact.findById(id).lean();
      const res = await request(app)
        .put("/api/contacts/" + id)
        .set({ Authorization: "Bearer " + other })
        .send({ email: "", phone: "" });
      expect(res.status).toBe(404);
      expect(await Contact.findById(id).lean()).toEqual(before);
    });

    it("still creates contacts without email or phone", async () => {
      const res = await request(app).post("/api/contacts").set(auth()).send({ name: "No Details", email: "", phone: "" });
      expect(res.status).toBe(201);
      expect(res.body.email).toBeUndefined();
      expect(res.body.phone).toBeUndefined();
    });
  });

  describe("CK-29 server-side search and type filter", () => {
    async function add(name: string, email: string, phone: string, type: string) {
      const res = await request(app).post("/api/contacts").set(auth()).send({ name, email, phone, type });
      expect(res.status).toBe(201);
    }
    const names = (body: { contacts: { name: string }[] }) => body.contacts.map((c) => c.name).sort();

    beforeEach(async () => {
      for (let i = 1; i <= 7; i += 1) await add(`Filler ${i}`, `filler${i}@example.com`, `555-011${i}`, "personal");
      await add("Zelda Older", "zelda@example.com", "555-0199", "professional");
      await add("Dot (Test)", "dot@example.com", "555-0188", "personal");
    });

    it("finds a match that is older than the first page", async () => {
      const first = await request(app).get("/api/contacts?limit=1").set(auth());
      expect(first.body.contacts.map((c: { name: string }) => c.name)).not.toContain("Zelda Older");
      const found = await request(app).get("/api/contacts?limit=5&q=zelda").set(auth());
      expect(found.status).toBe(200);
      expect(names(found.body)).toEqual(["Zelda Older"]);
      expect(found.body.total).toBe(1);
    });

    it("matches name, email or phone case-insensitively and combines with type", async () => {
      expect(names((await request(app).get("/api/contacts?q=ZELDA@EXAMPLE").set(auth())).body)).toEqual(["Zelda Older"]);
      expect(names((await request(app).get("/api/contacts?q=555-0199").set(auth())).body)).toEqual(["Zelda Older"]);
      const both = await request(app).get("/api/contacts?q=filler&type=professional").set(auth());
      expect(both.body.total).toBe(0);
      const typed = await request(app).get("/api/contacts?type=professional&limit=2").set(auth());
      expect(typed.body.total).toBe(1);
      expect(names(typed.body)).toEqual(["Zelda Older"]);
    });

    it("treats regular expression characters as literal text", async () => {
      const dot = await request(app).get("/api/contacts?q=" + encodeURIComponent("(Test)")).set(auth());
      expect(names(dot.body)).toEqual(["Dot (Test)"]);
      const any = await request(app).get("/api/contacts?q=" + encodeURIComponent(".*")).set(auth());
      expect(any.body.total).toBe(0);
    });

    it("pages filtered results and keeps the filtered total", async () => {
      const page = await request(app).get("/api/contacts?q=filler&limit=3&offset=6").set(auth());
      expect(page.body.total).toBe(7);
      expect(page.body.contacts).toHaveLength(1);
    });

    it("never returns another user's contacts", async () => {
      const other = await tokenFor("other@example.com");
      await request(app)
        .post("/api/contacts")
        .set({ Authorization: `Bearer ${other}` })
        .send({ name: "Zelda Other", type: "professional" });
      const mine = await request(app).get("/api/contacts?q=zelda").set(auth());
      expect(names(mine.body)).toEqual(["Zelda Older"]);
    });

    it("rejects a too long q and an unknown type", async () => {
      expect((await request(app).get("/api/contacts?q=" + "a".repeat(101)).set(auth())).status).toBe(400);
      expect((await request(app).get("/api/contacts?type=work").set(auth())).status).toBe(400);
    });
  });
});
