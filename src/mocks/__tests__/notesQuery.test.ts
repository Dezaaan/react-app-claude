import { describe, expect, it } from "vitest";

import type { Note } from "@/features/notes/types";
import { MAX_COUNTED_NOTES, queryNotes } from "@/mocks/notesQuery";

// The mock must behave like the backend, or tests prove the wrong thing.

const note = (n: number, title = `Note ${n}`, content = `Body ${n}`): Note => ({
  id: String(n),
  title,
  content,
  createdAt: new Date(Date.UTC(2026, 0, n)).toISOString(),
  updatedAt: new Date(Date.UTC(2026, 0, 30 - n)).toISOString(),
});

const notes = Array.from({ length: 25 }, (_, i) => note(i + 1));

const run = (query: string, data = notes) => {
  const result = queryNotes(data, new URLSearchParams(query));
  if (!result.ok) throw new Error(JSON.stringify(result));
  return result.page;
};

const ids = (query: string, data?: Note[]) =>
  run(query, data).items.map((n) => n.id);

describe("mock GET /notes", () => {
  it("defaults to page 1 of 20, newest first", () => {
    const page = run("");

    expect(page.items).toHaveLength(20);
    expect(page.items[0].id).toBe("25");
    expect(page.pagination).toEqual({
      page: 1,
      pageSize: 20,
      totalItems: 25,
      totalPages: 2,
      totalItemsCapped: false,
      nextCursor: expect.any(String),
    });
  });

  it("returns later pages, and an empty page past the end", () => {
    expect(ids("page=2&pageSize=10&sortOrder=asc")).toEqual([
      "11",
      "12",
      "13",
      "14",
      "15",
      "16",
      "17",
      "18",
      "19",
      "20",
    ]);
    expect(ids("page=9")).toEqual([]);
  });

  it("searches title or content, case-insensitively", () => {
    const data = [
      note(1, "Shopping", "milk"),
      note(2, "Work", "Buy MILK"),
      note(3, "Milkshake", "x"),
    ];

    expect(ids("search=milk&sortOrder=asc", data)).toEqual(["1", "2", "3"]);
    expect(ids("title=MILK", data)).toEqual(["3"]);
  });

  it("sorts by title and by updatedAt", () => {
    expect(ids("sortBy=title&sortOrder=asc&pageSize=3")).toEqual([
      "1",
      "10",
      "11",
    ]);
    // updatedAt runs the other way round from createdAt in this data.
    expect(ids("sortBy=updatedAt&pageSize=1")).toEqual(["1"]);
  });

  it("rejects what the backend rejects", () => {
    const result = queryNotes(
      notes,
      new URLSearchParams("pageSize=101&page=0"),
    );

    expect(result.ok).toBe(false);
    expect(!result.ok && Object.keys(result.fieldErrors ?? {}).sort()).toEqual([
      "page",
      "pageSize",
    ]);
  });
});

describe("mock GET /notes with cursors", () => {
  /** Every page, following `nextCursor` from the first one. */
  const walk = (query: string, data = notes) => {
    const seen: string[] = [];
    let page = run(query, data);
    seen.push(...page.items.map((n) => n.id));

    while (page.pagination.nextCursor) {
      page = run(`cursor=${page.pagination.nextCursor}&pageSize=7`, data);
      expect(page.pagination).not.toHaveProperty("totalItems");
      seen.push(...page.items.map((n) => n.id));
    }
    return seen;
  };

  it("pages through every note once, in order", () => {
    const all = ids("pageSize=25&sortBy=title&sortOrder=asc");

    expect(walk("pageSize=7&sortBy=title&sortOrder=asc")).toEqual(all);
  });

  it("keeps the search and breaks ties by id", () => {
    // Same title for all, so only the id decides the order.
    const data = Array.from({ length: 10 }, (_, i) =>
      note(i + 1, "Same", i % 2 ? "milk" : "tea"),
    );

    expect(walk("pageSize=2&sortBy=title&search=milk", data)).toEqual([
      "8",
      "6",
      "4",
      "2",
      "10",
    ]);
  });

  it("counts up to 1,000 and says when there are more", () => {
    const many = Array.from({ length: 1_005 }, (_, i) => note(i + 1));

    expect(run("", many).pagination).toMatchObject({
      totalItems: MAX_COUNTED_NOTES,
      totalPages: 50,
      totalItemsCapped: true,
    });
  });

  it("accepts the cursor's own sort repeated next to it", () => {
    const cursor = run("sortBy=title").pagination.nextCursor;

    expect(
      queryNotes(notes, new URLSearchParams(`cursor=${cursor}&sortBy=title`))
        .ok,
    ).toBe(true);
  });

  it.each([
    ["an unreadable cursor", "cursor=nope", "INVALID_CURSOR"],
    ["a different sort", "sortBy=title&cursor=CURSOR", "CURSOR_MISMATCH"],
    ["a different search", "search=x&cursor=CURSOR", "CURSOR_MISMATCH"],
    ["a page number too", "page=2&cursor=CURSOR", "VALIDATION_ERROR"],
  ])("rejects %s", (_label, query, code) => {
    const cursor = run("").pagination.nextCursor!;
    const result = queryNotes(
      notes,
      new URLSearchParams(query.replace("CURSOR", cursor)),
    );

    expect(result).toMatchObject({ ok: false, code });
  });

  it("doesn't count search or title results", () => {
    for (const filter of ["search=note", "title=note"]) {
      expect(run(`${filter}&page=2&pageSize=10`).pagination).toEqual({
        page: 2,
        pageSize: 10,
        nextCursor: expect.any(String),
      });
    }
  });
});
