import "server-only";

import { desc, eq, inArray, sql } from "drizzle-orm";
import { db } from "@/db";
import {
  electricityBill,
  landlord,
  paymentAllocation,
  paymentMethod,
  paymentReceipt,
  property,
  rentBill,
  tenant,
  unit,
} from "@/db/schema";

export type PaymentAllocationRecord = {
  id: string;
  chargeType: "rent" | "light_bill" | "other";
  description: string;
  billReference: string;
  amount: string;
  gstRate: string;
  totalAmount: string;
};

export type PaymentRecord = {
  id: string;
  receiptNumber: string;
  tenant: string;
  tenantId: string;
  property: string;
  amount: number;
  date: string;
  paidAt: string;
  status: "Paid" | "Pending" | "Overpaid";
  balance: number;
  method: (typeof paymentMethod.enumValues)[number];
  allocationMode: "lump_sum" | "bill_wise";
  reference: string;
  note: string;
  allocations: PaymentAllocationRecord[];
  summary: string;
  initials: string;
  color: string;
};

const colors = ["#e7e3fb", "#dcefeb", "#f9e6d1", "#f6dfe6", "#e1e8f5"];

function initials(name: string) {
  return name
    .trim()
    .split(/\s+/)
    .map((part) => part[0])
    .join("")
    .slice(0, 2)
    .toUpperCase();
}

function colorFor(id: string) {
  const value = Array.from(id).reduce((total, character) => total + character.charCodeAt(0), 0);
  return colors[value % colors.length];
}

export async function getPayments(userId: string): Promise<PaymentRecord[]> {
  const receipts = await db
    .select({
      id: paymentReceipt.id,
      receiptNumber: paymentReceipt.receiptNumber,
      tenantId: tenant.id,
      tenantName: tenant.name,
      propertyName: property.name,
      unitNumber: unit.unitNumber,
      amount: paymentReceipt.amount,
      paidAt: paymentReceipt.paidAt,
      method: paymentReceipt.method,
      allocationMode: paymentReceipt.allocationMode,
      reference: paymentReceipt.reference,
      note: paymentReceipt.note,
    })
    .from(paymentReceipt)
    .innerJoin(landlord, eq(paymentReceipt.landlordId, landlord.id))
    .innerJoin(tenant, eq(paymentReceipt.tenantId, tenant.id))
    .innerJoin(unit, eq(tenant.unitId, unit.id))
    .innerJoin(property, eq(unit.propertyId, property.id))
    .where(eq(landlord.userId, userId))
    .orderBy(desc(paymentReceipt.paidAt), desc(paymentReceipt.createdAt));

  if (!receipts.length) return [];

  const [allocations, tenantBalances] = await Promise.all([
    db
      .select({
        id: paymentAllocation.id,
        receiptId: paymentAllocation.paymentReceiptId,
        chargeType: paymentAllocation.chargeType,
        description: paymentAllocation.description,
        billReference: paymentAllocation.billReference,
        amount: paymentAllocation.amountBeforeGst,
        gstRate: paymentAllocation.gstRate,
        totalAmount: paymentAllocation.totalAmount,
      })
      .from(paymentAllocation)
      .where(inArray(paymentAllocation.paymentReceiptId, receipts.map((item) => item.id)))
      .orderBy(paymentAllocation.createdAt, paymentAllocation.id),
    db
      .select({
        tenantId: tenant.id,
        openingBalance: tenant.openingBalance,
        rentBilled: sql<string>`coalesce((
          select sum(${rentBill.amount})
          from ${rentBill}
          where ${rentBill.tenantId} = ${tenant.id}
        ), 0)`,
        electricityBilled: sql<string>`coalesce((
          select sum(${electricityBill.amount})
          from ${electricityBill}
          where ${electricityBill.tenantId} = ${tenant.id}
        ), 0)`,
        totalPaid: sql<string>`coalesce((
          select sum(${paymentReceipt.amount})
          from ${paymentReceipt}
          where ${paymentReceipt.tenantId} = ${tenant.id}
        ), 0)`,
      })
      .from(tenant)
      .innerJoin(landlord, eq(tenant.landlordId, landlord.id))
      .where(eq(landlord.userId, userId)),
  ]);

  const receiptAllocations = new Map<string, PaymentAllocationRecord[]>();
  for (const { receiptId, ...allocation } of allocations) {
    const items = receiptAllocations.get(receiptId) ?? [];
    items.push({ ...allocation, description: allocation.description ?? "", billReference: allocation.billReference ?? "" });
    receiptAllocations.set(receiptId, items);
  }

  const balances = new Map(tenantBalances.map((item) => {
    const totalBilled =
      Math.max(0, item.openingBalance) +
      Number(item.rentBilled) +
      Number(item.electricityBilled);
    const difference = Number(item.totalPaid) - totalBilled;
    return [item.tenantId, {
      status: Math.abs(difference) <= 0.005
        ? "Paid" as const
        : difference > 0
          ? "Overpaid" as const
          : "Pending" as const,
      balance: Math.abs(difference),
    }];
  }));

  return receipts.map((receipt) => ({
    id: receipt.id,
    receiptNumber: receipt.receiptNumber,
    tenant: receipt.tenantName,
    tenantId: receipt.tenantId,
    property: `${receipt.propertyName} · Unit ${receipt.unitNumber}`,
    amount: Number(receipt.amount),
    date: new Intl.DateTimeFormat("en-IN", {
      day: "2-digit",
      month: "short",
      year: "numeric",
    }).format(receipt.paidAt),
    paidAt: receipt.paidAt.toISOString().slice(0, 10),
    status: balances.get(receipt.tenantId)?.status ?? "Paid",
    balance: balances.get(receipt.tenantId)?.balance ?? 0,
    method: receipt.method,
    allocationMode: receipt.allocationMode,
    reference: receipt.reference ?? "",
    note: receipt.note ?? "",
    allocations: receiptAllocations.get(receipt.id) ?? [],
    summary:
      receipt.allocationMode === "lump_sum"
        ? "Lump sum"
        : [...new Set(receiptAllocations.get(receipt.id)?.map((item) =>
          item.chargeType === "rent" ? "Rent" : item.chargeType === "light_bill" ? "Light bill" : item.description || "Other",
        ))].join(", "),
    initials: initials(receipt.tenantName),
    color: colorFor(receipt.tenantId),
  }));
}
