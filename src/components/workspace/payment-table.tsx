"use client";

import { useState } from "react";
import { ChevronRight, Search } from "lucide-react";
import type { PaymentRecord } from "@/lib/payments";
import { Button } from "@/components/ui/button";
import { ListPagination, rowsPerPage } from "@/components/workspace/list-pagination";
import { cn, formatCurrency } from "@/lib/utils";

export function PaymentTable({ rows, onViewAll, onOpenPayment }: {
  rows: PaymentRecord[];
  onViewAll?: () => void;
  onOpenPayment: (payment: PaymentRecord) => void;
}) {
  const [search, setSearch] = useState("");
  const [requestedPage, setPage] = useState(0);
  const query = search.trim().toLowerCase();
  const matching = query ? rows.filter((payment) =>
    `${payment.tenant} ${payment.property} ${payment.receiptNumber} ${payment.reference} ${payment.date}`
      .toLowerCase().includes(query),
  ) : rows;
  const page = Math.min(requestedPage, Math.max(0, Math.ceil(matching.length / rowsPerPage) - 1));
  const displayed = onViewAll ? rows.slice(0, 4) : matching.slice(page * rowsPerPage, (page + 1) * rowsPerPage);
  const desktopColumns = "md:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_7rem_minmax(6rem,0.55fr)_3.5rem] md:gap-x-4";

  return (
    <section className="min-w-0 overflow-hidden border border-border bg-card">
      <div className="flex flex-wrap items-center justify-between gap-2 px-3 py-3 sm:px-4">
        <h2 className="text-base font-semibold">{onViewAll ? "Recent payments" : "Payment history"}</h2>
        {onViewAll ? (
          <Button variant="ghost" size="sm" onClick={onViewAll}>View all payments <ChevronRight /></Button>
        ) : (
          <label className="relative w-full sm:w-64">
            <span className="sr-only">Search payments</span>
            <Search className="pointer-events-none absolute left-2.5 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden="true" />
            <input type="search" className="h-9 w-full rounded-md border border-border bg-background pl-8 pr-2 text-sm focus-visible:outline-2 focus-visible:outline-ring" placeholder="Search tenant or receipt" value={search} onChange={(event) => { setSearch(event.target.value); setPage(0); }} />
          </label>
        )}
      </div>
      {!onViewAll && displayed.length > 0 && (
        <div aria-hidden="true" className={cn("hidden border-t border-border bg-background/50 px-4 py-2 text-xs text-muted-foreground md:grid", desktopColumns)}>
          <span>Tenant / receipt</span><span>Property</span><span>Date</span><span className="text-right">Amount</span>
        </div>
      )}
      {displayed.length ? (
        <ul className="divide-y divide-border border-t border-border">
          {displayed.map((payment) => (
            <li key={payment.id}>
              <button
                type="button"
                aria-label={`Open payment ${payment.receiptNumber}`}
                onClick={() => onOpenPayment(payment)}
                className={cn("grid min-h-14 w-full grid-cols-[minmax(0,1fr)_auto_2.75rem] items-center gap-x-2 px-3 py-2 text-left hover:bg-white/5 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring sm:px-4", !onViewAll && desktopColumns)}
              >
                <span className="min-w-0">
                  <span className="block truncate text-sm font-semibold">{payment.tenant}</span>
                  <span className="block truncate text-[11px] text-muted-foreground">{payment.receiptNumber}</span>
                </span>
                {!onViewAll && <span className="hidden truncate text-xs text-muted-foreground md:block">{payment.property}</span>}
                {!onViewAll && <span className="hidden text-xs tabular-nums text-muted-foreground md:block">{payment.date}</span>}
                <span className="text-right tabular-nums">
                  <span className="block whitespace-nowrap text-sm font-semibold">{formatCurrency(payment.amount)}</span>
                  <span className={cn("block text-[11px] text-muted-foreground", !onViewAll && "md:hidden")}>{payment.date}</span>
                </span>
                <span className="flex items-center justify-end gap-0.5 text-[11px] font-semibold text-primary" aria-hidden="true">
                  Open <ChevronRight className="size-3.5 shrink-0" />
                </span>
              </button>
            </li>
          ))}
        </ul>
      ) : (
        <p className="border-t border-border px-3 py-6 text-center text-sm text-muted-foreground">{query ? "No payments match your search." : "No payments recorded yet."}</p>
      )}
      {!onViewAll && <ListPagination page={page} count={matching.length} onChange={setPage} />}
    </section>
  );
}
