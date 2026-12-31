"use client";

import { useMemo, useState } from "react";

/**
 * Paginación local para listas ya cargadas. La página se acota al rango
 * válido en render (sin setState dentro de effects).
 */
export function usePagination<T>(items: T[], pageSize = 10) {
  const [page, setPage] = useState(1);
  const totalItems = items.length;
  const totalPages = Math.max(1, Math.ceil(totalItems / pageSize));
  const currentPage = Math.min(page, totalPages);
  const pageItems = useMemo(
    () => items.slice((currentPage - 1) * pageSize, currentPage * pageSize),
    [items, currentPage, pageSize]
  );
  return {
    page: currentPage,
    setPage,
    pageItems,
    totalItems,
    totalPages,
    pageSize,
  };
}
