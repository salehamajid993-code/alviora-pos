export type DiscountType = "percent" | "fixed";
export type TaxMode = "exclusive" | "inclusive";

export interface CartDiscount {
  type: DiscountType;
  value: number;
}

export interface BillableItem {
  id: string;
  name: string;
  price: number;
  qty: number;
  stock?: number;
  trackStock?: boolean;
  discountType?: DiscountType;
  discountValue?: number;
}

export interface CalculatedLineItem extends BillableItem {
  grossAmount: number;
  itemDiscountAmount: number;
  netAfterItemDiscount: number;
  lineTaxAmount: number;
  lineTotal: number;
}

export interface BillingBreakdown {
  items: CalculatedLineItem[];
  grossSubtotal: number;
  itemDiscountsTotal: number;
  afterItemDiscounts: number;
  orderDiscountAmount: number;
  totalDiscount: number;
  taxableAmount: number;
  taxAmount: number;
  grandTotal: number;
}

function clampNonNegative(num: number): number {
  if (!Number.isFinite(num) || num < 0) return 0;
  return num;
}

function roundMoney(num: number): number {
  return Math.round((num + Number.EPSILON) * 100) / 100;
}

export function calculateDiscountAmount(
  baseAmount: number,
  type: DiscountType,
  value: number
): number {
  const base = clampNonNegative(baseAmount);
  const val = clampNonNegative(value);
  if (base <= 0 || val <= 0) return 0;

  if (type === "percent") {
    const cappedPct = Math.min(val, 100);
    return roundMoney((base * cappedPct) / 100);
  }
  return roundMoney(Math.min(val, base));
}

export function calculateBilling(params: {
  items: BillableItem[];
  orderDiscount: CartDiscount;
  taxRatePercent: number;
  taxMode: TaxMode;
}): BillingBreakdown {
  const { items, orderDiscount, taxRatePercent, taxMode } = params;
  const safeTaxRate = clampNonNegative(taxRatePercent);
  const taxFraction = safeTaxRate / 100;

  let grossSubtotal = 0;
  let itemDiscountsTotal = 0;

  const preItems = items.map((item) => {
    const unitPrice = clampNonNegative(item.price);
    const qty = Math.max(0, Math.floor(item.qty || 0));
    const grossAmount = roundMoney(unitPrice * qty);
    const discType: DiscountType = item.discountType || "percent";
    const discVal = clampNonNegative(item.discountValue || 0);
    const itemDiscountAmount = calculateDiscountAmount(
      grossAmount,
      discType,
      discVal
    );
    const netAfterItemDiscount = roundMoney(
      Math.max(0, grossAmount - itemDiscountAmount)
    );

    grossSubtotal = roundMoney(grossSubtotal + grossAmount);
    itemDiscountsTotal = roundMoney(itemDiscountsTotal + itemDiscountAmount);

    return {
      ...item,
      qty,
      grossAmount,
      itemDiscountAmount,
      netAfterItemDiscount,
    };
  });

  const afterItemDiscounts = roundMoney(
    Math.max(0, grossSubtotal - itemDiscountsTotal)
  );
  const orderDiscountAmount = calculateDiscountAmount(
    afterItemDiscounts,
    orderDiscount.type,
    orderDiscount.value
  );

  const netAfterAllDiscounts = roundMoney(
    Math.max(0, afterItemDiscounts - orderDiscountAmount)
  );

  let taxableAmount = netAfterAllDiscounts;
  let taxAmount = 0;
  let grandTotal = netAfterAllDiscounts;

  if (safeTaxRate > 0 && netAfterAllDiscounts > 0) {
    if (taxMode === "inclusive") {
      taxableAmount = roundMoney(netAfterAllDiscounts / (1 + taxFraction));
      taxAmount = roundMoney(netAfterAllDiscounts - taxableAmount);
      grandTotal = netAfterAllDiscounts;
    } else {
      taxableAmount = netAfterAllDiscounts;
      taxAmount = roundMoney(netAfterAllDiscounts * taxFraction);
      grandTotal = roundMoney(taxableAmount + taxAmount);
    }
  }

  const calculatedItems: CalculatedLineItem[] = preItems.map((line) => {
    const share =
      afterItemDiscounts > 0
        ? line.netAfterItemDiscount / afterItemDiscounts
        : 0;
    const allocatedOrderDiscount = roundMoney(orderDiscountAmount * share);
    const lineNet = roundMoney(
      Math.max(0, line.netAfterItemDiscount - allocatedOrderDiscount)
    );
    const lineTaxAmount =
      taxMode === "inclusive"
        ? roundMoney(
            safeTaxRate > 0 ? lineNet - lineNet / (1 + taxFraction) : 0
          )
        : roundMoney(lineNet * taxFraction);
    const lineTotal =
      taxMode === "inclusive"
        ? lineNet
        : roundMoney(lineNet + lineTaxAmount);

    return {
      ...line,
      lineTaxAmount,
      lineTotal,
    };
  });

  return {
    items: calculatedItems,
    grossSubtotal,
    itemDiscountsTotal,
    afterItemDiscounts,
    orderDiscountAmount,
    totalDiscount: roundMoney(itemDiscountsTotal + orderDiscountAmount),
    taxableAmount,
    taxAmount,
    grandTotal,
  };
}

export function formatMoney(amount: number, currencySymbol = "₹"): string {
  const safe = Number.isFinite(amount) ? amount : 0;
  const formatted = safe.toLocaleString("en-IN", {
    minimumFractionDigits: safe % 1 === 0 ? 0 : 2,
    maximumFractionDigits: 2,
  });
  return `${currencySymbol || "₹"}${formatted}`;
}
