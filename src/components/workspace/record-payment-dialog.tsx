"use client";

import { useActionState, useEffect, useState } from "react";
import { Check, LoaderCircle, Plus, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { DatePickerInput, FormSelect } from "@/components/ui/form-controls";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { recordPayment, updatePayment, type PaymentActionState } from "@/app/dashboard/payments/actions";
import type { PaymentRecord } from "@/lib/payments";
import type { RentBillRecord } from "@/lib/rent-billing";
import type { TenantRecord } from "@/lib/tenants";
import { formatBillingMonth } from "@/lib/financial-year";
import { cn, formatCurrency } from "@/lib/utils";
import { useLanguage } from "@/components/language-provider";
import { receiptMessage, whatsappLink } from "@/lib/whatsapp";
import { Field, FieldError, inputClass } from "@/components/workspace/shared";

type AllocationDraft = {
  id: string;
  chargeType: "rent" | "light_bill" | "other";
  description: string;
  billReference: string;
  amount: string;
  gstRate: string;
};

export const initialPaymentState: PaymentActionState = { status: "idle", message: "" };

export const paymentMethodLabels = {
  bank_transfer: "Bank transfer / UPI",
  cash: "Cash",
  check: "Cheque",
  card: "Card",
} satisfies Record<PaymentRecord["method"], string>;

export function emptyAllocation(id = "initial"): AllocationDraft {
  return { id, chargeType: "rent", description: "", billReference: "", amount: "", gstRate: "0" };
}

export function RecordPaymentDialog({
  open,
  onOpenChange,
  tenants,
  rentBills,
  initialTenantId = "",
  initialAmount,
  landlordName,
  claim,
  editing,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  tenants: TenantRecord[];
  rentBills: RentBillRecord[];
  initialTenantId?: string;
  initialAmount?: number;
  landlordName: string;
  editing?: PaymentRecord;
  /** Confirming a tenant's "I've paid": fills the form and links the receipt to the claim. */
  claim?: { id: string; paidOn: string; method: "upi" | "bank_transfer" | "cash" | "check"; reference: string; note: string };
}) {
  const [state, formAction, pending] = useActionState(editing ? updatePayment.bind(null, editing.id) : recordPayment, initialPaymentState);
  const { language } = useLanguage();
  const [mode, setMode] = useState(editing?.allocationMode ?? "lump_sum");
  const [tenantId, setTenantId] = useState(initialTenantId);
  const [amountEdited, setAmountEdited] = useState(false);
  const [reference, setReference] = useState(editing?.reference ?? claim?.reference ?? "");
  const [note, setNote] = useState(editing?.note ?? claim?.note ?? "");
  const [allocations, setAllocations] = useState<AllocationDraft[]>(editing?.allocations.length ? editing.allocations : [
    {
      ...emptyAllocation(),
      chargeType: "rent",
      description: "Monthly rent",
      amount: editing ? String(editing.amount) : initialAmount && initialAmount > 0 ? String(Math.round(initialAmount * 100) / 100) : "",
    },
  ]);
  const selectedTenant = tenants.find((tenant) => tenant.id === tenantId);
  const rentBill = rentBills.find((bill) => bill.tenantId === tenantId);
  const configuredTds = selectedTenant?.tdsEnabled ? selectedTenant.tdsRate : 0;

  useEffect(() => {
    if (state.status !== "success") return;
    if (editing) {
      toast.success("Payment updated");
      onOpenChange(false);
      return;
    }
    const receipt = state.receipt;
    const renter = receipt ? tenants.find((item) => item.id === receipt.tenantId) : undefined;
    toast.success("Payment recorded", {
      description: receipt && renter ? "Send the tenant their rent receipt on WhatsApp." : state.message,
      duration: receipt && renter ? 12_000 : undefined,
      action: receipt && renter
        ? {
            label: "Send receipt",
            onClick: () => {
              window.open(
                whatsappLink(renter.phone, receiptMessage({
                  tenantName: renter.name,
                  landlordName,
                  amount: receipt.amount,
                  receiptUrl: receipt.shareUrl,
                  language,
                })),
                "_blank",
                "noopener,noreferrer",
              );
            },
          }
        : undefined,
    });
    onOpenChange(false);
  }, [editing, landlordName, language, onOpenChange, state, tenants]);

  function changeMode(nextMode: "lump_sum" | "bill_wise") {
    if (nextMode === mode) return;
    setMode(nextMode);
    if (nextMode === "lump_sum" && allocations.length > 1) {
      setAllocations([{ ...emptyAllocation(), description: "Monthly rent", amount: total.toFixed(2) }]);
    }
  }

  function updateAllocation(id: string, values: Partial<AllocationDraft>) {
    if (values.amount !== undefined || values.gstRate !== undefined) setAmountEdited(true);
    setAllocations((current) =>
      current.map((allocation) => allocation.id === id ? { ...allocation, ...values } : allocation),
    );
  }

  function fillRentAmount(bill?: RentBillRecord) {
    setAmountEdited(false);
    setAllocations([{
      ...emptyAllocation(),
      description: "Monthly rent",
      amount: bill && bill.tdsRate > 0 ? String(Math.round(bill.pending * 100) / 100) : "",
    }]);
  }

  function changeTenant(nextTenantId: string) {
    setTenantId(nextTenantId);
    if (claim || mode !== "lump_sum" || amountEdited) return;
    fillRentAmount(rentBills.find((bill) => bill.tenantId === nextTenantId));
  }

  const total = allocations.reduce((sum, allocation) => {
    const paise = Math.round((Number(allocation.amount) || 0) * 100);
    return sum + paise + Math.round((paise * (Number(allocation.gstRate) || 0)) / 100);
  }, 0) / 100;

  return (
    <Dialog open={open} onOpenChange={(nextOpen) => { if (!pending) onOpenChange(nextOpen); }}>
      <DialogContent className="flex max-h-[90dvh] max-w-[780px] flex-col gap-0 overflow-hidden">
        <div className="min-w-0 shrink-0 pr-8">
          <DialogTitle>{editing ? "Edit payment" : claim ? "Confirm tenant’s payment" : "Record a payment"}</DialogTitle>
          <DialogDescription>
            {editing ? `${editing.receiptNumber} · ${editing.tenant}` : claim
              ? "Check the details against your bank or UPI app. Adjust the amount if you received something different."
              : "Record the amount you received, as a lump sum or by bill."}
          </DialogDescription>
        </div>
        <form action={formAction} className="mt-3 flex min-h-0 flex-col">
          <div className="min-h-0 space-y-3 overflow-y-auto overscroll-contain px-px pb-3">
            <input type="hidden" name="allocationMode" value={mode} />
            {claim && <input type="hidden" name="claimId" value={claim.id} />}
            <input
              type="hidden"
              name="allocations"
              value={JSON.stringify(allocations.map((allocation) => ({
                chargeType: allocation.chargeType,
                description: allocation.description,
                billReference: allocation.billReference,
                amount: allocation.amount,
                gstRate: allocation.gstRate,
              })))}
            />
            {!editing && <Field label="Tenant">
              <FormSelect
                required
                className={inputClass}
                name="tenantId"
                value={tenantId}
                onValueChange={changeTenant}
                aria-label="Tenant"
                invalid={Boolean(state.errors?.tenantId)}
                placeholder="Select a tenant"
                options={tenants.map((item) => ({
                  value: item.id,
                  label: `${item.name} — ${item.propertyName} · Unit ${item.unitNumber}`,
                }))}
              />
              {state.errors?.tenantId && <FieldError message={state.errors.tenantId} />}
            </Field>}

            {!editing && !claim && rentBill && rentBill.tdsRate > 0 && (
              <section aria-label="Rent bill and TDS" className="space-y-2 border border-primary/20 bg-primary/5 p-3 text-xs">
                <p className="font-semibold">Rent for {formatBillingMonth(rentBill.billingPeriod)}</p>
                <dl className="grid grid-cols-3 gap-2 tabular-nums">
                  <div><dt className="text-muted-foreground">Before TDS</dt><dd>{formatCurrency(rentBill.baseAmount + rentBill.gstAmount)}</dd></div>
                  <div><dt className="text-muted-foreground">TDS ({rentBill.tdsRate}%)</dt><dd>−{formatCurrency(rentBill.tdsAmount)}</dd></div>
                  <div><dt className="text-muted-foreground">Net billed</dt><dd className="font-semibold">{formatCurrency(rentBill.amount)}</dd></div>
                </dl>
                {rentBill.paid > 0.005 && <p>Remaining after earlier payments {formatCurrency(rentBill.pending)}</p>}
                {mode === "lump_sum" && (Math.abs(Number(allocations[0].amount) - rentBill.pending) > 0.005 || Number(allocations[0].gstRate) > 0) && (
                  <Button type="button" variant="outline" size="sm" onClick={() => fillRentAmount(rentBill)}>Use net rent balance</Button>
                )}
              </section>
            )}
            {!editing && !claim && configuredTds > 0 && (!rentBill || rentBill.tdsRate <= 0) && (
              <p role="status" className="border border-primary/20 bg-primary/5 p-3 text-xs text-muted-foreground">
                {rentBill
                  ? `This rent bill was issued without TDS and still shows ${formatCurrency(rentBill.pending)} due. The tenant now has ${configuredTds}% TDS configured. A lower payment will leave a balance on this bill.`
                  : `This tenant has ${configuredTds}% TDS configured and no unpaid rent bill. Enter the amount you actually received.`}
              </p>
            )}

            <div>
              <p className="mb-2 text-xs font-semibold text-white/65">Allocation</p>
              <div className="grid grid-cols-2 border border-white/[0.08] bg-white/[0.02] p-1">
                {([
                  ["lump_sum", "Lump sum"],
                  ["bill_wise", "Bill wise"],
                ] as const).map(([value, label]) => (
                  <button
                    key={value}
                    type="button"
                    aria-pressed={mode === value}
                    onClick={() => changeMode(value)}
                    className={cn(
                      "h-9 text-xs font-bold transition-colors",
                      mode === value ? "bg-[#e4c77a] text-[#111111]" : "text-white/40 hover:text-white/65",
                    )}
                  >
                    {label}
                  </button>
                ))}
              </div>
            </div>

            {mode === "lump_sum" ? (
              <PaymentAmountFields
                allocation={allocations[0]}
                onChange={(values) => updateAllocation(allocations[0].id, values)}
              />
            ) : (
              <section className="space-y-3">
                <div className="flex items-center justify-between">
                  <div>
                    <p className="text-xs font-semibold text-white/65">Bills paid</p>
                    <p className="mt-1 text-[11px] text-[#8b91a0]">Add rent, light bill, or any other charge.</p>
                  </div>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => setAllocations((current) => [...current, emptyAllocation(crypto.randomUUID())])}
                  >
                    <Plus className="size-3.5" /> Add bill
                  </Button>
                </div>
                {allocations.map((allocation, index) => (
                  <div key={allocation.id} className="border border-white/[0.09] bg-white/[0.018] p-4">
                    <div className="mb-3 flex items-center justify-between">
                      <p className="text-[10px] font-semibold uppercase tracking-[0.12em] text-white/45">Bill {index + 1}</p>
                      {allocations.length > 1 && (
                        <button
                          type="button"
                          aria-label={`Remove bill ${index + 1}`}
                          onClick={() => setAllocations((current) => current.filter((item) => item.id !== allocation.id))}
                          className="grid size-8 place-items-center text-[#df8a70] hover:bg-[#c96a4e]/10"
                        >
                          <Trash2 className="size-4" />
                        </button>
                      )}
                    </div>
                    <div className="grid gap-3 sm:grid-cols-2">
                      <Field label="Charge type">
                        <FormSelect
                          className={inputClass}
                          value={allocation.chargeType}
                          onValueChange={(value) => updateAllocation(allocation.id, {
                            chargeType: value as AllocationDraft["chargeType"],
                          })}
                          options={[
                            { value: "rent", label: "Rent" },
                            { value: "light_bill", label: "Light bill" },
                            { value: "other", label: "Other" },
                          ]}
                        />
                      </Field>
                      <Field label="Bill number / month">
                        <input
                          className={inputClass}
                          value={allocation.billReference}
                          onChange={(event) => updateAllocation(allocation.id, { billReference: event.target.value })}
                          placeholder="e.g. July 2026 or LB-104"
                        />
                      </Field>
                      {allocation.chargeType === "other" && (
                        <Field label="Description">
                          <input
                            className={inputClass}
                            value={allocation.description}
                            onChange={(event) => updateAllocation(allocation.id, { description: event.target.value })}
                            placeholder="Maintenance, parking, etc."
                          />
                        </Field>
                      )}
                      <PaymentAmountFields
                        allocation={allocation}
                        onChange={(values) => updateAllocation(allocation.id, values)}
                        compact
                      />
                    </div>
                  </div>
                ))}
              </section>
            )}

            {state.errors?.allocations && <FieldError message={state.errors.allocations} />}

            <div className="grid gap-3 sm:grid-cols-2">
              <Field label="Payment date">
                <DatePickerInput
                  name="paidAt"
                  defaultValue={editing?.paidAt ?? claim?.paidOn ?? new Date().toISOString().slice(0, 10)}
                  className={inputClass}
                  invalid={Boolean(state.errors?.paidAt)}
                  required
                />
                {state.errors?.paidAt && <FieldError message={state.errors.paidAt} />}
              </Field>
              <Field label="Payment method">
                <FormSelect
                  className={inputClass}
                  name="method"
                  defaultValue={editing?.method ?? (claim?.method === "cash" || claim?.method === "check" ? claim.method : "bank_transfer")}
                  options={Object.entries(paymentMethodLabels).map(([value, label]) => ({ value, label }))}
                />
              </Field>
              <Field label="Transaction reference">
                <input className={inputClass} name="reference" value={reference} onChange={(event) => setReference(event.target.value)} maxLength={100} placeholder="UTR, cheque no., etc." />
              </Field>
              <Field label="Note">
                <input className={inputClass} name="note" value={note} onChange={(event) => setNote(event.target.value)} maxLength={1000} placeholder="Optional note" />
              </Field>
            </div>

            {!editing && !tenants.length && <p className="text-xs text-[#df8a70]">Add a tenant in an editable rental before recording a payment.</p>}
          </div>
          <div className="shrink-0 border-t border-border pt-3">
            <div aria-live="polite">
              {state.status === "error" && <p className="mb-2 text-xs font-medium text-[#df8a70]">{state.message}</p>}
            </div>
            <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1">
              <div>
                <p className="text-xs text-muted-foreground">Total received</p>
                <p className="text-lg font-bold tabular-nums text-primary">{formatCurrency(total)}</p>
              </div>
              <div className="ml-auto flex items-center gap-1">
                <Button type="button" size="sm" variant="ghost" onClick={() => onOpenChange(false)} disabled={pending}>Cancel</Button>
                <Button type="submit" size="sm" disabled={pending || (!editing && !tenants.length) || total <= 0}>
                  {pending ? <LoaderCircle className="size-4 animate-spin" /> : <Check className="size-4" />}
                  {pending ? "Saving..." : editing ? "Save changes" : claim ? "Confirm payment" : "Save payment"}
                </Button>
              </div>
            </div>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}

export function PaymentAmountFields({
  allocation,
  onChange,
  compact = false,
}: {
  allocation: AllocationDraft;
  onChange: (values: Partial<AllocationDraft>) => void;
  compact?: boolean;
}) {
  const hasGst = Number(allocation.gstRate) > 0;
  return (
    <>
      <Field label={compact ? "Amount before GST (₹)" : "Amount received before GST (₹)"}>
        <input
          required
          className={inputClass}
          type="number"
          min="0.01"
          step="0.01"
          value={allocation.amount}
          onChange={(event) => onChange({ amount: event.target.value })}
          placeholder="0.00"
        />
      </Field>
      <div className={compact ? "" : "grid gap-3 sm:grid-cols-2"}>
        <label className="flex h-11 items-center gap-3 rounded-none border border-white/[0.09] bg-white/[0.018] px-3.5 text-xs font-semibold text-white/65">
          <input
            className="size-4 accent-[#e4c77a]"
            type="checkbox"
            checked={hasGst}
            onChange={(event) => onChange({ gstRate: event.target.checked ? "18" : "0" })}
          />
          Include GST
        </label>
        {hasGst && (
          <Field label="GST rate (%)">
            <input
              required
              className={inputClass}
              type="number"
              min="0.01"
              max="100"
              step="0.01"
              value={allocation.gstRate}
              onChange={(event) => onChange({ gstRate: event.target.value })}
            />
          </Field>
        )}
      </div>
    </>
  );
}
