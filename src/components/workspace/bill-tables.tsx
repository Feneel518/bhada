"use client";

import { useState } from "react";
import { ChevronRight, Search } from "lucide-react";
import { ListPagination, rowsPerPage } from "@/components/workspace/list-pagination";
import { statusStyles } from "@/components/workspace/shared";
import type { RentBillingSummary } from "@/lib/rent-billing";
import type { ElectricityBillRecord } from "@/lib/electricity-billing";
import { formatBillingMonth, formatElectricityReadingDate } from "@/lib/financial-year";
import { cn, formatCurrency } from "@/lib/utils";

type BillRow = {
  id: string;
  billNumber: string;
  amount: number;
  pending: number;
  status: string;
  dueDate: string;
};

function BillList<Bill extends BillRow>({ bills, title, location, period, onViewBill }: {
  bills: Bill[];
  title: string;
  location: (bill: Bill) => string;
  period: (bill: Bill) => string;
  onViewBill: (bill: Bill) => void;
}) {
  const [search, setSearch] = useState("");
  const [requestedPage, setPage] = useState(0);
  const query = search.trim().toLowerCase();
  const matching = query ? bills.filter((bill) => `${bill.billNumber} ${location(bill)}`.toLowerCase().includes(query)) : bills;
  const page = Math.min(requestedPage, Math.max(0, Math.ceil(matching.length / rowsPerPage) - 1));
  const displayed = matching.slice(page * rowsPerPage, (page + 1) * rowsPerPage);

  return (
    <section className="min-w-0 overflow-hidden border border-border bg-card">
      <div className="flex flex-wrap items-center justify-between gap-2 px-3 py-3 sm:px-4">
        <h2 className="text-base font-semibold">{title}</h2>
        <label className="relative w-full sm:w-64">
          <span className="sr-only">Search bills</span>
          <Search className="pointer-events-none absolute left-2.5 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden="true" />
          <input type="search" className="h-9 w-full rounded-md border border-border bg-background pl-8 pr-2 text-sm focus-visible:outline-2 focus-visible:outline-ring" placeholder="Search bill number or name" value={search} onChange={(event) => { setSearch(event.target.value); setPage(0); }} />
        </label>
      </div>
      {displayed.length ? (
        <ul className="divide-y divide-border border-t border-border">
          {displayed.map((bill) => (
            <li key={bill.id}>
              <button type="button" aria-label={`View bill ${bill.billNumber}`} onClick={() => onViewBill(bill)} className="grid min-h-16 w-full grid-cols-[minmax(0,1fr)_auto_1rem] items-center gap-x-2 px-3 py-2 text-left hover:bg-white/5 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring sm:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_auto_1rem] sm:gap-x-4 sm:px-4">
                <span className="min-w-0">
                  <span className="block truncate text-sm font-semibold">{bill.billNumber}</span>
                  <span className="block truncate text-[11px] text-muted-foreground">{location(bill)}</span>
                  <span className="block truncate text-[11px] text-muted-foreground sm:hidden">{period(bill)}</span>
                </span>
                <span className="hidden min-w-0 text-xs sm:block">
                  <span className="block truncate text-muted-foreground">{period(bill)}</span>
                  <span className="block truncate text-muted-foreground">Due {bill.dueDate}</span>
                </span>
                <span className="text-right tabular-nums">
                  <span className="block whitespace-nowrap text-sm font-semibold">{formatCurrency(bill.amount)}</span>
                  <span className={cn("mt-0.5 inline-block px-1.5 py-0.5 text-[10px] font-semibold", statusStyles[bill.status] ?? statusStyles.Upcoming)}>{bill.status}</span>
                  {bill.pending > 0 && <span className="mt-0.5 hidden whitespace-nowrap text-[11px] text-muted-foreground sm:block">{formatCurrency(bill.pending)} due</span>}
                </span>
                <ChevronRight className="size-4 text-primary" aria-hidden="true" />
              </button>
            </li>
          ))}
        </ul>
      ) : (
        <p className="border-t border-border px-3 py-6 text-center text-sm text-muted-foreground">{query ? "No bills match your search." : "No bills for this financial year."}</p>
      )}
      <ListPagination page={page} count={matching.length} onChange={setPage} />
    </section>
  );
}

export function RentBillTable({ bills, financialYearLabel, onViewBill }: {
  bills: RentBillingSummary["bills"];
  financialYearLabel: string;
  onViewBill: (bill: RentBillingSummary["bills"][number]) => void;
}) {
  return <BillList bills={bills} title={`Rent bills · ${financialYearLabel}`} location={(bill) => bill.tenantName} period={(bill) => formatBillingMonth(bill.billingPeriod)} onViewBill={onViewBill} />;
}

export function ElectricityBillTable({ bills, financialYearLabel, onViewBill }: {
  bills: ElectricityBillRecord[];
  financialYearLabel: string;
  onViewBill: (bill: ElectricityBillRecord) => void;
}) {
  return <BillList bills={bills} title={`Electricity bills · ${financialYearLabel}`} location={(bill) => `${bill.propertyName} · Unit ${bill.unitNumber}`} period={(bill) => formatElectricityReadingDate(bill.billingPeriod)} onViewBill={onViewBill} />;
}
