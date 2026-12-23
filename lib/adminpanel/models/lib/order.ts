import { CreateUpdateConfig, FieldsModels } from "adminizer";

const hidden = () => ({ visible: false });

const ORDER_STATE_OPTIONS: Record<string, string> = {
  NEW: "New",
  CART: "Cart",
  CHECKOUT: "Checkout",
  PAYMENT: "Payment",
  ORDER: "Ordered",
  COOKING: "Cooking",
  ON_THE_WAY: "On the way",
  DONE: "Done",
  REJECT: "Rejected",
};

const SERVICE_TYPE_OPTIONS: Record<string, string> = {
  delivery: "Delivery",
  pickup: "Pickup",
  "dine-in": "Dine-in",
};

export { ORDER_STATE_OPTIONS, SERVICE_TYPE_OPTIONS };

/**
 * Controlled by `ADMIN_ORDER_DIRECT_EDIT` setting (false by default).
 * When false, `state`, `paid`, and `cookingPoints` stay read-only in the form
 * and are stripped on save so business logic and the orders board own them.
 */
let directEditEnabled = false;

const stateField: Record<string, any> = {
  title: "Status",
  type: "select",
  isIn: ORDER_STATE_OPTIONS,
  disabled: true,
  tooltip: "Current order status. Read-only by default; enable ADMIN_ORDER_DIRECT_EDIT to change directly.",
};

const paidField: Record<string, any> = {
  title: "Paid",
  type: "boolean",
  disabled: true,
  tooltip: "Whether the order is marked as paid. Read-only by default; enable ADMIN_ORDER_DIRECT_EDIT to change directly.",
};

const cookingPointsField: Record<string, any> = {
  title: "Cooking points (assigned)",
  type: "json",
  disabled: true,
  tooltip: "Assigned kitchens for this order; the first one is primary. Enable ADMIN_ORDER_DIRECT_EDIT to edit.",
  options: {
    name: "cooking-points-viewer",
  },
};

const serviceTypeField: Record<string, any> = {
  title: "Service type",
  type: "select",
  isIn: SERVICE_TYPE_OPTIONS,
  disabled: true,
  tooltip: "How the customer receives the order: delivery, pickup, or dine-in. Enable ADMIN_ORDER_DIRECT_EDIT to edit.",
};

/** Fields that are always read-only in the order edit form and stripped from POST payloads. */
const ALWAYS_READ_ONLY_FIELDS = [
  "id",
  "shortId",
  "orderedAt",
  "completedAt",
  "orderDate",
  "orderedOnPlatform",
  "pickupPoint",
  "maxWaitMinutes",
  "dishes",
  "dishesCount",
  "uniqueDishes",
  "totalWeight",
  "user",
  "customer",
  "address",
  "delivery",
  "basketTotal",
  "discountTotal",
  "bonusesTotal",
  "total",
  "spendBonus",
  "paymentMethod",
  "paymentMethodTitle",
  "isPaymentPromise",
  "promotionCode",
  "promotionCodeString",
  "promotionCodeDescription",
  "promotionState",
  "rmsDelivered",
  "rmsId",
  "rmsOrderNumber",
  "rmsOrderStatus",
  "rmsStatusCode",
  "rmsDeliveryDate",
  "rmsErrorCode",
  "rmsErrorMessage",
  "rmsOrderData",
  "customData",
  "logs",
  "hash",
  "nonce",
  "deviceId",
  "modifiers",
  "isPromoting",
  "promotionUnorderable",
  "promotionCodeCheckValidTill",
  "promotionFlatDiscount",
  "promotionDelivery",
  "promotionErrors",
  "isMixedConcept",
  "concept",
  "message",
  "tag",
  "createdAt",
  "updatedAt",
] as const;

const DIRECT_EDIT_FIELDS = ["state", "paid", "serviceType", "cookingPoints"] as const;

export function setOrderDirectEditMode(enabled: boolean): void {
  directEditEnabled = Boolean(enabled);
  const disabled = !directEditEnabled;
  const liveFields = typeof sails !== "undefined"
    ? (sails.hooks as any)?.adminpanel?.adminizer?.config?.models?.order?.edit?.fields
    : undefined;
  for (const fields of [OrderConfig.editFields, liveFields]) {
    if (!fields || typeof fields !== "object") continue;
    for (const key of DIRECT_EDIT_FIELDS) {
      if (fields[key] && typeof fields[key] === "object") {
        fields[key].disabled = disabled;
      }
    }
  }
}

export function isOrderDirectEditEnabled(): boolean {
  return directEditEnabled;
}

export class OrderConfig {
  static editFields: FieldsModels = {
    // --- Core status & assignment ---
    shortId: {
      title: "Order number",
      disabled: true,
      tooltip: "Short order number shown to the customer and staff.",
    },
    state: stateField,
    paid: paidField,
    problem: {
      title: "Problem",
      type: "boolean",
      tooltip: "Mark the order as having an issue that needs operator attention.",
    },
    serviceType: serviceTypeField,
    cookingPoints: cookingPointsField,
    logs: {
      title: "Order logs",
      type: "json",
      disabled: true,
      tooltip: "Chronological order log viewer with level filters.",
      options: {
        name: "order-logs-viewer",
      },
    },
    pickupPoint: {
      title: "Pickup point",
      disabled: true,
      tooltip: "Point chosen by the customer for pickup or dine-in.",
    },

    // --- Editable operator fields ---
    comment: {
      title: "Comment",
      type: "text",
      tooltip: "Customer or operator comment for this order.",
    },
    personsCount: {
      title: "Persons count",
      type: "string",
      tooltip: "Number of people / cutlery sets requested for the order.",
    },
    table: {
      title: "Dining table",
      type: "string",
      tooltip: "Table number or name for a dine-in order.",
    },
    date: {
      title: "Desired delivery time",
      type: "string",
      tooltip: "Target delivery or pickup time chosen for the order.",
    },
    trifleFrom: {
      title: "Change from",
      type: "number",
      tooltip: "Banknote amount the customer needs change from (cash payment).",
    },

    // --- Dishes ---
    dishes: {
      title: "Order dishes",
      type: "json",
      disabled: true,
      tooltip: "Items included in this order with quantities, modifiers, and prices.",
      options: {
        name: "order-dishes-viewer",
      },
    },
    dishesCount: {
      title: "Dishes count",
      disabled: true,
      tooltip: "Total number of item units in the order.",
    },
    uniqueDishes: {
      title: "Unique dishes",
      disabled: true,
      tooltip: "Number of distinct dish positions in the order.",
    },
    totalWeight: {
      title: "Total weight, g",
      disabled: true,
      tooltip: "Total weight of all dishes in the order in grams.",
    },

    // --- Customer & delivery ---
    user: {
      title: "Account",
      disabled: true,
      tooltip: "Registered customer account linked to this order.",
    },
    customer: {
      title: "Customer",
      type: "json",
      disabled: true,
      tooltip: "Customer contact snapshot submitted at checkout.",
    },
    address: {
      title: "Delivery address",
      type: "json",
      disabled: true,
      tooltip: "Delivery address entered for this order.",
    },
    delivery: {
      title: "Delivery calculation",
      type: "json",
      disabled: true,
      tooltip: "Calculated delivery zone, cost, and estimated delivery time.",
    },
    maxWaitMinutes: {
      title: "Max wait, min",
      disabled: true,
      tooltip: "Maximum waiting time in minutes for an ASAP order.",
    },

    // --- Totals, payment & promotions ---
    basketTotal: {
      title: "Basket total",
      disabled: true,
      tooltip: "Sum of dishes before discounts and delivery.",
    },
    discountTotal: {
      title: "Discount total",
      disabled: true,
      tooltip: "Total discount applied to the order.",
    },
    bonusesTotal: {
      title: "Bonuses spent",
      disabled: true,
      tooltip: "Total bonus amount applied to the order.",
    },
    total: {
      title: "Total",
      disabled: true,
      tooltip: "Final payable order total.",
    },
    spendBonus: {
      title: "Bonus details",
      type: "json",
      disabled: true,
      tooltip: "Selected bonus program and amount to spend.",
    },
    paymentMethod: {
      title: "Payment method",
      disabled: true,
      tooltip: "Payment method selected for the order.",
    },
    paymentMethodTitle: {
      title: "Payment method title",
      disabled: true,
      tooltip: "Payment method label captured at checkout.",
    },
    isPaymentPromise: {
      title: "Pay on receipt",
      type: "boolean",
      disabled: true,
      tooltip: "True when the order is paid upon delivery or pickup rather than online.",
    },
    promotionCode: {
      title: "Promo code",
      disabled: true,
      tooltip: "Promo code record linked to the order.",
    },
    promotionCodeString: {
      title: "Entered promo code",
      disabled: true,
      tooltip: "Promo code text entered by the customer.",
    },
    promotionCodeDescription: {
      title: "Promo code description",
      disabled: true,
      tooltip: "Description of the applied promo code.",
    },
    promotionState: {
      title: "Applied promotions",
      type: "json",
      disabled: true,
      tooltip: "Promotions evaluated and applied during order calculation.",
    },

    // --- Timestamps & source ---
    orderedOnPlatform: {
      title: "Order platform",
      disabled: true,
      tooltip: "Sales channel or platform where the order was placed.",
    },
    orderDate: {
      title: "Order date",
      disabled: true,
      tooltip: "Formatted order date string.",
    },
    orderedAt: {
      title: "Ordered at (timestamp)",
      disabled: true,
      tooltip: "Unix timestamp (seconds) when the order was placed.",
    },
    completedAt: {
      title: "Completed at (timestamp)",
      disabled: true,
      tooltip: "Unix timestamp (seconds) when the order was completed.",
    },

    // --- ERP / RMS ---
    rmsDelivered: {
      title: "Sent to ERP",
      type: "boolean",
      disabled: true,
      tooltip: "Whether the order was delivered to the external ERP/RMS.",
    },
    rmsId: {
      title: "ERP ID",
      disabled: true,
      tooltip: "Order identifier in the external ERP/RMS.",
    },
    rmsOrderNumber: {
      title: "ERP order number",
      disabled: true,
      tooltip: "Human-readable order number assigned by the ERP/RMS.",
    },
    rmsOrderStatus: {
      title: "ERP status",
      disabled: true,
      tooltip: "Current order status reported by the ERP/RMS.",
    },
    rmsStatusCode: {
      title: "ERP status code",
      disabled: true,
      tooltip: "Raw status code returned by the ERP/RMS.",
    },
    rmsDeliveryDate: {
      title: "ERP delivery date",
      disabled: true,
      tooltip: "Delivery date returned by the ERP/RMS.",
    },
    rmsErrorCode: {
      title: "ERP error code",
      disabled: true,
      tooltip: "Error code from the last failed ERP/RMS call.",
    },
    rmsErrorMessage: {
      title: "ERP error message",
      disabled: true,
      tooltip: "Error message from the last failed ERP/RMS call.",
    },
    rmsOrderData: {
      title: "ERP raw data",
      type: "json",
      disabled: true,
      tooltip: "Raw order payload returned by the external ERP/RMS.",
    },

    // --- Custom data ---
    customData: {
      title: "Custom data",
      type: "json",
      disabled: true,
      tooltip: "Additional module metadata attached to the order.",
    },

    // --- Hidden technical / deprecated fields ---
    id: hidden(),
    hash: hidden(),
    nonce: hidden(),
    deviceId: hidden(),
    modifiers: hidden(),
    isPromoting: hidden(),
    promotionUnorderable: hidden(),
    promotionCodeCheckValidTill: hidden(),
    promotionFlatDiscount: hidden(),
    promotionDelivery: hidden(),
    promotionErrors: hidden(),
    isMixedConcept: hidden(),
    concept: hidden(),
    message: hidden(),
    tag: hidden(),
    createdAt: hidden(),
    updatedAt: hidden(),
  };

  public static edit(): CreateUpdateConfig {
    return {
      fields: this.editFields,
      entityModifier<T>(entity: T): T {
        const next: Record<string, any> = { ...(entity as Record<string, any>) };
        for (const field of ALWAYS_READ_ONLY_FIELDS) {
          delete next[field];
        }
        if (!directEditEnabled) {
          for (const field of DIRECT_EDIT_FIELDS) {
            delete next[field];
          }
        }
        return next as T;
      },
    };
  }
}
