import { describe, it, expect } from "vitest";
import { DEFAULT_MOVIES, DEFAULT_MOVIE_LISTS } from "@/data/defaultMovies";

describe("defaultMovies data integrity", () => {
  it("has unique IDs across all DEFAULT_MOVIES entries", () => {
    const seen = new Set<string>();
    const duplicates: string[] = [];

    for (const movie of DEFAULT_MOVIES) {
      if (seen.has(movie.id)) {
        duplicates.push(movie.id);
      }
      seen.add(movie.id);
    }

    expect(duplicates).toEqual([]);
    expect(seen.size).toBe(DEFAULT_MOVIES.length);
  });

  it("has unique IDs across all DEFAULT_MOVIE_LISTS entries", () => {
    const ids = DEFAULT_MOVIE_LISTS.map((list) => list.id);
    expect(new Set(ids).size).toBe(ids.length);
  });

  it("references only existing, non-duplicated movie IDs in DEFAULT_MOVIE_LISTS", () => {
    const validIds = new Set(DEFAULT_MOVIES.map((movie) => movie.id));

    for (const list of DEFAULT_MOVIE_LISTS) {
      expect(
        new Set(list.movieIds).size,
        `List ${list.id} contains duplicate movieIds`,
      ).toBe(list.movieIds.length);

      for (const movieId of list.movieIds) {
        expect(
          validIds.has(movieId),
          `List ${list.id} references unknown movieId "${movieId}"`,
        ).toBe(true);
      }
    }
  });
});
