import { Dashboard } from "@/components/dashboard";
import type { ComponentProps } from "react";

type Props = ComponentProps<typeof Dashboard>;
const profile: NonNullable<Props["profile"]> = { businessName: "Shah Rentals", rentBillingPeriod: "previous", showOutstandingOnInvoice: true, phone: "", gstin: "", pan: "", address: "Ahmedabad", city: "Ahmedabad", state: "Gujarat", pincode: "380001", upiId: "shahrentals@okhdfcbank", dailySummaryEmail: true };
const tenants: Props["tenants"] = ["Aarav Mehta", "Priya Shah"].map((name, i) => ({
  id: `tenant-${i}`, unitId: `unit-${i}`, propertyName: "Shanti Residency", unitNumber: `${i + 101}`, name,
  email: "", phone: "", aadhaarMasked: "", panMasked: "", gstin: "", emergencyContact: "", emergencyPhone: "",
  leaseStart: "2026-01-01", leaseEnd: "2027-01-01", monthlyRent: 15000, rentBillingDay: 1, rentDueDay: 5,
  gstEnabled: false, gstRate: 0, gstTaxablePercent: 100, tdsEnabled: false, tdsRate: 0, securityDeposit: 30000,
  lockInMonths: null, noticePeriodMonths: null, rentEscalationPct: null, rentEscalationMonths: null, nextEscalationDate: "", leaseDocUrl: "", isActive: true, openingBalance: 0, creditBalance: 0, portalToken: `demo${i}`,
}));
const properties: Props["properties"] = [{ id: "property-1", name: "Shanti Residency", address: "Satellite Road", city: "Ahmedabad", state: "Gujarat", postalCode: "380015", electricityRate: 8.5, units: tenants.map((tenant, i) => ({ id: tenant.unitId, propertyId: "property-1", unitNumber: tenant.unitNumber, floor: "1", areaSqft: 800, status: "occupied", openingMeterReading: 100, openingMeterReadingDate: "2026-01-01", lastMeterReading: 250 + i * 50, lastMeterReadingDate: "2026-10-01", tenant })) }];
const originalBill: Props["rentBilling"]["bills"][number] = { id: "bill-1", tenantId: tenants[1].id, tenantName: tenants[1].name, billNumber: "RENT-202610-101", billingPeriod: "2026-09", issueDate: "2026-10-01", dueDate: "2026-10-05", baseAmount: 15000, gstRate: 0, gstAmount: 0, tdsRate: 0, tdsAmount: 0, amount: 15000, paid: 0, pending: 15000, status: "Overdue" };
const rentBilling: Props["rentBilling"] = { financialYearLabel: "FY 2026-27", periodLabel: "October 2026", billedThisMonth: 30000, paidThisMonth: 15000, pendingThisMonth: 15000, pendingTotal: 15000, openingBalancePending: 0, overdueTotal: 15000, overdueCount: 1, collectionRate: 50, bills: [originalBill], nextUnpaidBills: [originalBill] };
const payments: Props["payments"] = Array.from({ length: 10 }, (_, index) => ({
  id: `payment-${index + 1}`, receiptNumber: `RCPT-${index + 101}`, tenant: tenants[0].name,
  tenantId: tenants[0].id, property: "Shanti Residency · Unit 101", amount: 15000,
  date: "10 Oct 2026", paidAt: "2026-10-10", status: "Paid", balance: 0, method: "bank_transfer",
  allocationMode: "lump_sum", reference: "BANK-410", note: "October rent",
  allocations: [{ id: "allocation-1", chargeType: "rent", description: "Monthly rent", billReference: "", amount: "15000", gstRate: "0", totalAmount: "15000" }],
  summary: "October rent", initials: "AM", color: "#e7e3fb",
}));

export default async function WorkspacePreview({ searchParams }: { searchParams: Promise<{ state?: string; section?: string; fy?: string }> }) {
  const { state, section, fy } = await searchParams;
  const expired = state === "expired";
  const trial = state === "trial";
  const previousYear = fy === "2025";
  const partial = state === "tds-partial";
  const tds = state === "tds" || partial;
  const renters = tds ? tenants.map((tenant) => ({ ...tenant, tdsEnabled: true, tdsRate: 10 })) : tenants;
  const tdsBills = [
    { ...originalBill, tdsRate: 10, tdsAmount: 1500, amount: 13500, paid: partial ? 3500 : 0, pending: partial ? 10000 : 13500 },
    { ...originalBill, id: "bill-before-tds", billNumber: "RENT-202610-102", tenantId: renters[0].id, tenantName: renters[0].name },
  ];
  const billing = tds ? { ...rentBilling, bills: tdsBills, nextUnpaidBills: tdsBills } : rentBilling;
  return <Dashboard
    initialSection={section === "Payments" ? "Payments" : undefined}
    user={{ id: "ui-test", name: "Neel Shah", email: "test@example.com", image: null }}
    profile={profile} issuer={{ ...profile, email: "test@example.com" }}
    properties={properties} tenants={renters}
    payments={payments}
    rentBilling={previousYear ? { ...billing, financialYearLabel: "FY 2025-26", bills: [] } : billing} overviewRentBilling={billing} electricityBills={[]}
    financialYearStart={previousYear ? 2025 : 2026} financialYearOptions={[{ value: 2026, label: "FY 2026-27" }, { value: 2025, label: "FY 2025-26" }]}
    tenantAnalytics={[]} tenantLedgers={[]} notifications={[]} subscriptionReceipts={[]}
    incomeOverview={[4,5,6,7,8,9,10].map((month) => ({ period: `2026-${String(month).padStart(2,"0")}`, label: ["Apr","May","Jun","Jul","Aug","Sep","Oct"][month-4], description: "Rent collected", value: month === 10 ? 15000 : 30000 }))}
    subscription={{ active: trial, status: "none", currentPeriodEnd: null, cancelAtPeriodEnd: false, trialActive: trial, trialEligible: !trial && !expired, trialEndsAt: trial ? "2099-10-21T10:00:00Z" : expired ? "2026-01-01T10:00:00Z" : null }}
    shareLinks={{ "rent:bill-1": "http://localhost:3014/s/demo", "receipt:payment-1": "http://localhost:3014/s/receipt-demo" }}
    today="2026-10-26"
    appUrl="http://localhost:3014"
    meterReadings={state === "claim" ? [{ id: "m1", unitId: "unit-0", tenantId: tenants[0].id, tenantName: tenants[0].name, propertyName: "Shanti Residency", unitNumber: "101", previousReading: 250, previousDate: "2026-10-01", reading: 362.5, readingDate: "2026-10-25", rate: 8.5, note: "" }] : []}
    claims={state === "claim" ? [{ id: "claim-1", tenantId: tenants[1].id, tenantName: tenants[1].name, propertyName: "Shanti Residency", unitNumber: "102", amount: 15000, paidOn: "2026-10-25", method: "upi", reference: "430912345678", note: "October rent", createdAt: "2026-10-25T10:00:00Z" }] : []}
    rentalAccess={{ propertyIds: expired ? [] : ["property-1"], unitIds: expired ? [] : ["unit-0", "unit-1"], hasLockedRentals: expired }}
  />;
}
