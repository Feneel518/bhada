"use server";

import { and, eq } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { headers } from "next/headers";
import { db } from "@/db";
import { paymentAllocation, paymentClaim, paymentReceipt, tenant } from "@/db/schema";
import { auth } from "@/lib/auth";
import { ensureLandlord } from "@/lib/landlords";
import { getRentalAccess, RENTAL_LOCK_MESSAGE } from "@/lib/plan-access";
import { shareUrl } from "@/lib/share-links";

type PaymentField = "tenantId" | "paidAt" | "allocations";

export type PaymentActionState = {
  status: "idle" | "success" | "error";
  message: string;
  errors?: Partial<Record<PaymentField, string>>;
  receipt?: { id: string; number: string; tenantId: string; amount: number; shareUrl: string };
};

type RawAllocation = {
  chargeType?: unknown;
  description?: unknown;
  billReference?: unknown;
  amount?: unknown;
  gstRate?: unknown;
};

const fail = (message: string, errors?: PaymentActionState["errors"]): PaymentActionState => ({
  status: "error",
  message,
  errors,
});

function text(value: unknown, maxLength = 250) {
  return typeof value === "string" ? value.trim().slice(0, maxLength) : "";
}

function moneyToPaise(value: unknown) {
  const raw = text(value, 30);
  if (!/^\d+(?:\.\d{1,2})?$/.test(raw)) return null;
  const [rupees, paise = ""] = raw.split(".");
  const amount = Number(rupees) * 100 + Number(paise.padEnd(2, "0"));
  return Number.isSafeInteger(amount) && amount > 0 ? amount : null;
}

function asMoney(paise: number) {
  return (paise / 100).toFixed(2);
}

export async function recordPayment(
  _previousState: PaymentActionState,
  formData: FormData,
): Promise<PaymentActionState> {
  return savePayment(formData);
}

export async function updatePayment(
  id: string,
  _previousState: PaymentActionState,
  formData: FormData,
): Promise<PaymentActionState> {
  const receiptId = text(id, 100);
  return receiptId ? savePayment(formData, receiptId) : fail("Payment not found.");
}

async function savePayment(
  formData: FormData,
  editingReceiptId?: string,
): Promise<PaymentActionState> {
  const session = await auth.api.getSession({ headers: await headers() });
  if (!session) return fail("Your session has expired. Please sign in again.");

  const submittedTenantId = text(formData.get("tenantId"), 100);
  const allocationMode = formData.get("allocationMode") === "bill_wise" ? "bill_wise" : "lump_sum";
  const paidAtInput = text(formData.get("paidAt"), 10);
  const paidAt = /^\d{4}-\d{2}-\d{2}$/.test(paidAtInput)
    ? new Date(`${paidAtInput}T12:00:00Z`)
    : null;
  const methodInput = text(formData.get("method"), 30);
  const method = ["bank_transfer", "cash", "check", "card"].includes(methodInput)
    ? (methodInput as "bank_transfer" | "cash" | "check" | "card")
    : "bank_transfer";

  const errors: PaymentActionState["errors"] = {};
  if (!editingReceiptId && !submittedTenantId) errors.tenantId = "Choose a tenant.";
  if (!paidAt || Number.isNaN(paidAt.getTime()) || paidAt.toISOString().slice(0, 10) !== paidAtInput) {
    errors.paidAt = "Choose a valid payment date.";
  }

  let rawAllocations: RawAllocation[] = [];
  try {
    const parsed: unknown = JSON.parse(text(formData.get("allocations"), 50_000));
    if (Array.isArray(parsed)) rawAllocations = parsed;
  } catch {
    // The field-level error below gives the user a useful recovery path.
  }

  if (!rawAllocations.length || rawAllocations.length > 50) {
    errors.allocations = "Add at least one valid payment amount.";
  }

  const allocations = rawAllocations.flatMap((raw) => {
    if (!raw || typeof raw !== "object") return [];
    const amountPaise = moneyToPaise(raw.amount);
    const chargeType = ["rent", "light_bill", "other"].includes(text(raw.chargeType))
      ? (text(raw.chargeType) as "rent" | "light_bill" | "other")
      : null;
    const gstRate = Number(text(raw.gstRate, 10) || "0");
    if (
      amountPaise === null ||
      !chargeType ||
      !Number.isFinite(gstRate) ||
      gstRate < 0 ||
      gstRate > 100
    ) {
      return [];
    }
    const gstPaise = Math.round((amountPaise * gstRate) / 100);
    return [{
      chargeType,
      description: text(raw.description) || null,
      billReference: text(raw.billReference, 100) || null,
      amountBeforeGst: asMoney(amountPaise),
      gstRate: gstRate.toFixed(2),
      gstAmount: asMoney(gstPaise),
      totalAmount: asMoney(amountPaise + gstPaise),
      totalPaise: amountPaise + gstPaise,
    }];
  });

  if (allocations.length !== rawAllocations.length) {
    errors.allocations = "Every line needs a valid positive amount and GST rate.";
  }
  if (allocationMode === "lump_sum" && allocations.length !== 1) {
    errors.allocations = "A lump-sum payment must contain one amount.";
  }
  const totalPaise = allocations.reduce((sum, allocation) => sum + allocation.totalPaise, 0);
  if (totalPaise > 999_999_999_999) errors.allocations = "This payment exceeds the maximum supported amount.";
  if (Object.keys(errors).length) return fail("Please correct the highlighted fields.", errors);

  const owner = await ensureLandlord(session.user);
  const [originalReceipt] = editingReceiptId ? await db
    .select({ id: paymentReceipt.id, tenantId: paymentReceipt.tenantId, number: paymentReceipt.receiptNumber })
    .from(paymentReceipt)
    .where(and(eq(paymentReceipt.id, editingReceiptId), eq(paymentReceipt.landlordId, owner.id)))
    .limit(1) : [];
  if (editingReceiptId && !originalReceipt) return fail("Payment not found or you no longer have access to it.");
  const tenantId = originalReceipt?.tenantId ?? submittedTenantId;
  const [ownedTenant] = await db
    .select({ id: tenant.id, unitId: tenant.unitId })
    .from(tenant)
    .where(and(eq(tenant.id, tenantId), eq(tenant.landlordId, owner.id)))
    .limit(1);
  if (!ownedTenant) return fail("Tenant not found or you no longer have access to it.", {
    tenantId: "Choose one of your tenants.",
  });

  if (!(await getRentalAccess(owner)).unitIds.includes(ownedTenant.unitId)) return fail(RENTAL_LOCK_MESSAGE);

  // Confirming a tenant's "I've paid" claim records it as a normal payment.
  const claimId = originalReceipt ? "" : text(formData.get("claimId"), 100);
  if (claimId) {
    const [claim] = await db
      .select({ status: paymentClaim.status, tenantId: paymentClaim.tenantId })
      .from(paymentClaim)
      .where(and(eq(paymentClaim.id, claimId), eq(paymentClaim.landlordId, owner.id)))
      .limit(1);
    if (!claim || claim.status !== "pending") return fail("This payment was already confirmed or rejected.");
    if (claim.tenantId !== tenantId) return fail("This claim belongs to a different tenant.", { tenantId: "Keep the tenant who sent the payment." });
  }
  // Reusing the claim id as the receipt id means two confirmations of the same
  // claim (two tabs, double tap) collide on the primary key instead of
  // recording the payment twice.
  const receiptId = originalReceipt?.id ?? (claimId || crypto.randomUUID());
  const receiptNumber = originalReceipt?.number ?? `RCPT-${paidAtInput.replaceAll("-", "")}-${receiptId.slice(0, 6).toUpperCase()}`;
  const receiptValues = {
    allocationMode,
    amount: asMoney(totalPaise),
    paidAt: paidAt!,
    method,
    reference: text(formData.get("reference"), 100) || null,
    note: text(formData.get("note"), 1_000) || null,
  } as const;
  const createdAt = Date.now();
  const allocationRows = allocations.map((allocation, index) => ({
    id: crypto.randomUUID(),
    paymentReceiptId: receiptId,
    chargeType: allocation.chargeType,
    description: allocation.description,
    billReference: allocation.billReference,
    amountBeforeGst: allocation.amountBeforeGst,
    gstRate: allocation.gstRate,
    gstAmount: allocation.gstAmount,
    totalAmount: allocation.totalAmount,
    createdAt: new Date(createdAt + index),
  }));

  try {
    if (originalReceipt) {
      // Update the receipt first to lock it before replacing its lines in the same transaction.
      await db.batch([
        db.update(paymentReceipt).set(receiptValues)
          .where(and(eq(paymentReceipt.id, receiptId), eq(paymentReceipt.landlordId, owner.id))),
        db.delete(paymentAllocation).where(eq(paymentAllocation.paymentReceiptId, receiptId)),
        db.insert(paymentAllocation).values(allocationRows),
      ]);
    } else await db.batch([
      db.insert(paymentReceipt).values({
        id: receiptId,
        landlordId: owner.id,
        tenantId,
        receiptNumber,
        ...receiptValues,
      }),
      db.insert(paymentAllocation).values(allocationRows),
      ...(claimId
        ? [db.update(paymentClaim)
            .set({ status: "confirmed", reviewedAt: new Date(), paymentReceiptId: receiptId })
            .where(and(eq(paymentClaim.id, claimId), eq(paymentClaim.landlordId, owner.id), eq(paymentClaim.status, "pending")))]
        : []),
    ]);
  } catch (error) {
    if (claimId) return fail("This payment was already confirmed.");
    if (originalReceipt) return fail("Couldn’t save the changes. Try again.");
    throw error;
  }

  revalidatePath("/dashboard");
  return {
    status: "success",
    message: originalReceipt ? `Updated payment ${receiptNumber}.` : `Payment recorded as ${receiptNumber}.`,
    receipt: {
      id: receiptId,
      number: receiptNumber,
      tenantId,
      amount: totalPaise / 100,
      shareUrl: await shareUrl("receipt", receiptId),
    },
  };
}
