const PAGE_SIZE = 1000;

export interface PaginatableResult<T> {
  data: T[] | null;
  count?: number | null;
  error: { message: string } | null;
}

/**
 * Contorna o limite padrão `max_rows = 1000` do PostgREST/Supabase paginando via
 * `.range(from, to)`. Quando a 1ª página retorna `count > 1000`, busca todas as
 * páginas restantes em paralelo (`Promise.all`) para manter baixa latência na Vercel.
 */
export async function fetchAllSupabaseRows<T>(
  fetchPage: (from: number, to: number) => PromiseLike<PaginatableResult<T>>,
  maxRows = 25000,
): Promise<T[]> {
  const first = await fetchPage(0, PAGE_SIZE - 1);
  if (first.error) {
    throw new Error(
      `Falha ao paginar consulta Supabase: ${first.error.message}`,
    );
  }

  const rows = [...(first.data ?? [])];
  if (rows.length < PAGE_SIZE) {
    return rows;
  }

  if (typeof first.count === "number" && first.count > PAGE_SIZE) {
    const target = Math.min(first.count, maxRows);
    const promises: Array<PromiseLike<PaginatableResult<T>>> = [];
    for (let from = PAGE_SIZE; from < target; from += PAGE_SIZE) {
      const to = Math.min(from + PAGE_SIZE - 1, target - 1);
      promises.push(fetchPage(from, to));
    }

    const rest = await Promise.all(promises);
    for (const page of rest) {
      if (page.error) {
        throw new Error(
          `Falha ao paginar consulta Supabase: ${page.error.message}`,
        );
      }
      if (page.data) rows.push(...page.data);
    }
    return rows;
  }

  // Fallback sequencial caso o servidor não retorne count
  let from = PAGE_SIZE;
  while (from < maxRows) {
    const page = await fetchPage(from, from + PAGE_SIZE - 1);
    if (page.error) {
      throw new Error(
        `Falha ao paginar consulta Supabase: ${page.error.message}`,
      );
    }
    const chunk = page.data ?? [];
    rows.push(...chunk);
    if (chunk.length < PAGE_SIZE) break;
    from += PAGE_SIZE;
  }

  return rows;
}
