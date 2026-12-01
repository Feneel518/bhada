"use client";

import { ChevronLeft, ChevronRight } from "lucide-react";
import { Button } from "@/components/ui/button";

export const rowsPerPage = 8;

export function ListPagination({ page, count, onChange }: {
  page: number;
  count: number;
  onChange: (page: number) => void;
}) {
  if (count <= rowsPerPage) return null;

  return (
    <div className="flex items-center justify-between gap-2 border-t border-border px-3 py-2 sm:px-4">
      <p aria-live="polite" className="text-xs tabular-nums text-muted-foreground">
        {page * rowsPerPage + 1}–{Math.min((page + 1) * rowsPerPage, count)} of {count}
      </p>
      <div className="flex gap-1">
        <Button type="button" size="icon" variant="outline" aria-label="Previous page" disabled={page === 0} onClick={() => onChange(page - 1)}><ChevronLeft /></Button>
        <Button type="button" size="icon" variant="outline" aria-label="Next page" disabled={(page + 1) * rowsPerPage >= count} onClick={() => onChange(page + 1)}><ChevronRight /></Button>
      </div>
    </div>
  );
}
