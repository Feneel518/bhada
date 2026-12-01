"use client";

import { FileText, Pencil } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { paymentMethodLabels } from "@/components/workspace/record-payment-dialog";
import type { PaymentRecord } from "@/lib/payments";
import { formatCurrency } from "@/lib/utils";

const chargeLabels = { rent: "Rent", light_bill: "Electricity", other: "Other" };

export function PaymentDetailDialog({ payment, receiptUrl, onEdit, onClose }: {
  payment: PaymentRecord;
  receiptUrl?: string;
  onEdit?: () => void;
  onClose: () => void;
}) {
  return (
    <Dialog open onOpenChange={(open) => { if (!open) onClose(); }}>
      <DialogContent className="max-h-[90dvh] max-w-lg overflow-y-auto">
        <div className="min-w-0 pr-6">
          <DialogTitle>Payment details</DialogTitle>
          <DialogDescription className="mt-1 break-words">{payment.receiptNumber}</DialogDescription>
        </div>
        <div className="min-w-0 border-y border-border py-3">
          <p className="text-2xl font-semibold tabular-nums text-primary">{formatCurrency(payment.amount)}</p>
          <p className="mt-1 break-words text-sm font-semibold">{payment.tenant}</p>
          <p className="break-words text-xs text-muted-foreground">{payment.property}</p>
        </div>
        <dl className="grid grid-cols-2 gap-x-3 gap-y-2.5 text-sm">
          <div><dt className="text-xs text-muted-foreground">Payment date</dt><dd>{payment.date}</dd></div>
          <div><dt className="text-xs text-muted-foreground">Payment method</dt><dd>{paymentMethodLabels[payment.method]}</dd></div>
          {payment.reference && <div className="col-span-2"><dt className="text-xs text-muted-foreground">Transaction reference</dt><dd className="break-words">{payment.reference}</dd></div>}
          {payment.note && <div className="col-span-2"><dt className="text-xs text-muted-foreground">Note</dt><dd className="whitespace-pre-wrap break-words">{payment.note}</dd></div>}
        </dl>
        {payment.allocations.length > 0 && (
          <div className="border-t border-border pt-2.5">
            <h3 className="text-sm font-semibold">Allocation</h3>
            <ul className="mt-1 divide-y divide-border text-sm">
              {payment.allocations.map((line) => (
                <li key={line.id} className="flex justify-between gap-2 py-2">
                  <div className="min-w-0">
                    <p className="break-words">{line.description || chargeLabels[line.chargeType]}</p>
                    {(line.billReference || Number(line.gstRate) > 0) && <p className="break-words text-xs text-muted-foreground">
                      {[line.billReference, Number(line.gstRate) > 0 ? `${Number(line.gstRate)}% GST` : ""].filter(Boolean).join(" · ")}
                    </p>}
                  </div>
                  <span className="shrink-0 tabular-nums">{formatCurrency(Number(line.totalAmount))}</span>
                </li>
              ))}
            </ul>
          </div>
        )}
        <div className="flex flex-wrap items-center justify-end gap-2">
          {!onEdit && <p className="mr-auto text-xs text-muted-foreground">This rental is read-only on your current plan.</p>}
          {receiptUrl && <Button asChild variant="outline"><a href={receiptUrl} target="_blank" rel="noreferrer"><FileText /> View receipt</a></Button>}
          {onEdit && <Button type="button" onClick={onEdit}><Pencil /> Edit payment</Button>}
        </div>
      </DialogContent>
    </Dialog>
  );
}
