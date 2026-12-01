"use client";

import { useTransition } from "react";
import { useRouter } from "next/navigation";
import { Building2, Download, Plus, Upload } from "lucide-react";
import { Button } from "@/components/ui/button";
import { FormSelect } from "@/components/ui/form-controls";
import type { PaymentRecord } from "@/lib/payments";
import type { RentBillingSummary } from "@/lib/rent-billing";
import type { ElectricityBillRecord } from "@/lib/electricity-billing";
import { type FinancialYearOption } from "@/lib/financial-year";
import type { PropertyRecord, UnitRecord } from "@/lib/properties";
import type { TenantRecord } from "@/lib/tenants";
import { PaymentTable } from "@/components/workspace/payment-table";
import { ElectricityBillTable, RentBillTable } from "@/components/workspace/bill-tables";
import { TenantList } from "@/components/workspace/tenant-list";
import { PropertyCard } from "@/components/workspace/property-card";
import { cn } from "@/lib/utils";

const paymentViews = ["History", "Rent bills", "Electricity"] as const;
export type PaymentView = (typeof paymentViews)[number];

export function SectionView({
  section,
  payments: rows,
  onOpenPayment,
  paymentView,
  onPaymentViewChange,
  rentBilling,
  electricityBills,
  financialYearStart,
  financialYearOptions,
  properties,
  tenants,
  portfolioActive,
  allowedPropertyIds,
  onAddProperty,
  onEditProperty,
  onAddUnit,
  onEditUnit,
  onRecordPayment,
  onAddElectricityBill,
  onAddTenant,
  onEditTenant,
  onViewTenant,
  onViewRentBill,
  onViewElectricityBill,
  remindHref,
  portalInviteHref,
  onImport,
}: {
  section: string;
  payments: PaymentRecord[];
  onOpenPayment: (payment: PaymentRecord) => void;
  paymentView: PaymentView;
  onPaymentViewChange: (view: PaymentView) => void;
  rentBilling: RentBillingSummary;
  electricityBills: ElectricityBillRecord[];
  financialYearStart: number;
  financialYearOptions: FinancialYearOption[];
  properties: PropertyRecord[];
  tenants: TenantRecord[];
  portfolioActive: boolean;
  allowedPropertyIds: string[];
  onAddProperty: () => void;
  onEditProperty: (property: PropertyRecord) => void;
  onAddUnit: (property: PropertyRecord) => void;
  onEditUnit: (property: PropertyRecord, unit: UnitRecord) => void;
  onRecordPayment: () => void;
  onAddElectricityBill: () => void;
  onAddTenant: () => void;
  onEditTenant: (tenant: TenantRecord) => void;
  onViewTenant: (tenant: TenantRecord) => void;
  onViewRentBill: (bill: RentBillingSummary["bills"][number]) => void;
  onViewElectricityBill: (bill: ElectricityBillRecord) => void;
  remindHref?: (tenant: TenantRecord) => string | null;
  portalInviteHref?: (tenant: TenantRecord) => string;
  onImport?: () => void;
}) {
  const router = useRouter();
  const [changingYear, startYearChange] = useTransition();
  const descriptions: Record<string, string> = {
    Properties: "Manage buildings, units, and occupancy.",
    Tenants: "Keep every tenant and lease in one place.",
  };
  function exportSection() {
    const params = new URLSearchParams({ section });
    if (section === "Payments") params.set("fy", String(financialYearStart));
    const anchor = document.createElement("a");
    anchor.href = `/api/export?${params.toString()}`;
    document.body.appendChild(anchor);
    anchor.click();
    anchor.remove();
  }

  const hasExportData =
    section === "Properties"
      ? properties.length > 0
      : section === "Tenants"
        ? tenants.length > 0
        : rentBilling.bills.length > 0 || electricityBills.length > 0 || rows.length > 0;
  const canExport = portfolioActive && hasExportData;
  const exportButton = (
    <Button
      type="button"
      variant="outline"
      onClick={exportSection}
      disabled={!canExport || changingYear}
      title={!portfolioActive ? "CSV export is included with Portfolio." : undefined}
    >
      <Download className="size-4" /> Export CSV
    </Button>
  );

  if (section === "Payments") {
    return (
      <div className="space-y-3 sm:space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h1 className="text-[28px] leading-tight tracking-tight sm:text-[34px]">Payments</h1>
          <Button onClick={onRecordPayment}><Plus className="size-4" /> Record payment</Button>
        </div>
        <div role="group" aria-label="Payment views" className="grid grid-cols-3 border border-border bg-card sm:flex">
          {paymentViews.map((view) => (
            <button key={view} type="button" aria-pressed={paymentView === view} onClick={() => onPaymentViewChange(view)} className={cn(
              "min-h-11 border-b-2 px-1 text-sm font-semibold focus-visible:z-10 focus-visible:outline-2 focus-visible:outline-ring sm:px-6",
              paymentView === view ? "border-primary bg-primary/10 text-primary" : "border-transparent text-muted-foreground hover:text-foreground",
            )}>{view}</button>
          ))}
        </div>
        <div className="flex flex-wrap items-center gap-2" aria-busy={changingYear}>
          {paymentView === "Electricity" && (
            <Button type="button" variant="outline" onClick={onAddElectricityBill}>
              <Plus className="size-4" /> Add electricity bill
            </Button>
          )}
          <div className="flex flex-wrap items-center gap-2 sm:ml-auto">
            <FormSelect
              aria-label={paymentView === "History" ? "Financial year for CSV export" : "Financial year"}
              className="h-11 w-auto max-w-full text-xs font-semibold"
              disabled={changingYear}
              value={String(financialYearStart)}
              onValueChange={(value) => {
                const url = new URL(window.location.href);
                url.searchParams.set("fy", value);
                startYearChange(() => router.push(`${url.pathname}${url.search}`, { scroll: false }));
              }}
              options={financialYearOptions.map((option) => ({
                value: String(option.value),
                label: paymentView === "History" ? `Export ${option.label}` : option.label,
              }))}
            />
            {exportButton}
          </div>
        </div>
        {paymentView === "History" ? (
          <PaymentTable rows={rows} onOpenPayment={onOpenPayment} />
        ) : paymentView === "Rent bills" ? (
          <RentBillTable key={financialYearStart} bills={rentBilling.bills} financialYearLabel={rentBilling.financialYearLabel} onViewBill={onViewRentBill} />
        ) : (
          <ElectricityBillTable key={financialYearStart} bills={electricityBills} financialYearLabel={rentBilling.financialYearLabel} onViewBill={onViewElectricityBill} />
        )}
      </div>
    );
  }

  return (
    <div className="animate-rise">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
        <div>
          <p className="text-xs text-[#8a909f] sm:text-sm">Portfolio</p>
          <h1 className="mt-1 font-display text-[29px] font-extrabold tracking-[-0.045em] sm:text-[34px]">{section}</h1>
          <p className="mt-1 text-[13px] text-[#747b8b] sm:text-sm">{descriptions[section]}</p>
        </div>
        <div className="grid grid-cols-2 gap-2 sm:flex sm:flex-wrap">
          {exportButton}
          {(section === "Properties" || section === "Tenants") && onImport && (
            <Button variant="outline" onClick={onImport}>
              <Upload className="size-4" /> Import from Excel
            </Button>
          )}
          <Button
            onClick={section === "Properties" ? onAddProperty : onAddTenant}
            className="col-span-2 sm:col-auto"
          >
            <Plus className="size-4" /> {section === "Properties" ? "Add property" : "Add tenant"}
          </Button>
        </div>
      </div>
      <div className="mt-7">
        {section === "Properties" ? (
          properties.length ? (
            <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
              {properties.map((property) => (
                <PropertyCard
                  key={property.id}
                  property={property}
                  readOnly={!allowedPropertyIds.includes(property.id)}
                  onEdit={onEditProperty}
                  onAddUnit={onAddUnit}
                  onEditUnit={onEditUnit}
                />
              ))}
            </div>
          ) : (
            <div className="grid min-h-[360px] place-items-center rounded-[24px] border border-dashed border-[#dcdfe8] bg-white p-8 text-center">
              <div>
                <span className="mx-auto grid size-14 place-items-center rounded-2xl bg-[#efeffd] text-[#5b5bd6]"><Building2 className="size-6" /></span>
                <h2 className="mt-5 font-display text-lg font-bold">No properties found</h2>
                <p className="mt-2 text-sm text-[#858b9a]">Add a property or clear your search to see your portfolio.</p>
                <Button className="mt-5" onClick={onAddProperty}><Plus className="size-4" /> Add property</Button>
              </div>
            </div>
          )
        ) : (
          <TenantList
            tenants={tenants}
            onAdd={onAddTenant}
            onEdit={onEditTenant}
            remindHref={remindHref}
            portalInviteHref={portalInviteHref}
            onView={onViewTenant}
          />
        )}
      </div>
    </div>
  );
}
