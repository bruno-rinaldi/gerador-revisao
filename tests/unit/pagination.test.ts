import { describe, expect, it } from "vitest";
import { fetchAllSupabaseRows } from "@/lib/supabase/pagination";

describe("fetchAllSupabaseRows (contorno max_rows=1000 PostgREST)", () => {
  it("retorna em 1 única chamada quando há menos de 1000 registros", async () => {
    let calls = 0;
    const rows = await fetchAllSupabaseRows(async (from, to) => {
      calls++;
      expect(from).toBe(0);
      expect(to).toBe(999);
      return { data: [{ id: 1 }, { id: 2 }], count: 2, error: null };
    });

    expect(calls).toBe(1);
    expect(rows).toHaveLength(2);
  });

  it("busca todas as páginas acima de 1000 registros em paralelo usando count exato", async () => {
    const total = 2450;
    const dataset = Array.from({ length: total }, (_, i) => ({ id: i + 1 }));
    const ranges: Array<[number, number]> = [];

    const rows = await fetchAllSupabaseRows(async (from, to) => {
      ranges.push([from, to]);
      return {
        data: dataset.slice(from, to + 1),
        count: total,
        error: null,
      };
    });

    expect(rows).toHaveLength(total);
    expect(rows[0].id).toBe(1);
    expect(rows[total - 1].id).toBe(total);
    expect(ranges).toEqual([
      [0, 999],
      [1000, 1999],
      [2000, 2449],
    ]);
  });

  it("usa fallback sequencial quando count não é informado", async () => {
    const total = 2100;
    const dataset = Array.from({ length: total }, (_, i) => ({ id: i + 1 }));

    const rows = await fetchAllSupabaseRows(async (from, to) => ({
      data: dataset.slice(from, to + 1),
      error: null,
    }));

    expect(rows).toHaveLength(total);
    expect(rows[total - 1].id).toBe(total);
  });
});
