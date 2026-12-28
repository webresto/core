import { GroupConfig } from "./lib/group";
import { ProductConfig } from "./lib/product";
import { OrderConfig, ORDER_STATE_OPTIONS, SERVICE_TYPE_OPTIONS } from "./lib/order";
import { NotificationConfig } from "./lib/notification";
import { summarizeWorktime } from "../controls/worktimeViewerHelper";
import { summarizeModifiers } from "../controls/modifiersEditorHelper";
import { summarizeTags } from "../controls/tagsEditorHelper";

// Shared worktime field config: clean editable schedule editor in edit/add,
// compact text summary in list. The custom "worktime-viewer" control renders
// the editor; the list keeps a read-only summary.
const worktimeEditField = {
  title: "Work Time",
  type: "json",
  tooltip: "Operating hours schedule.",
  options: {
    name: "worktime-viewer",
  },
};
const worktimeListField = {
  title: "Work Time",
  displayModifier(value: unknown) {
    return summarizeWorktime(value);
  },
};

// Shared modifiers field config: the "modifiers-editor" custom control renders a
// two-level form (groups → options) in add/edit; the list shows a compact summary.
const modifiersEditField = {
  title: "Modifiers",
  type: "json",
  tooltip: "Dish modifiers: groups of modifier options with min/max/required rules.",
  options: {
    name: "modifiers-editor",
  },
};
const modifiersListField = {
  title: "Modifiers",
  displayModifier(value: unknown) {
    return summarizeModifiers(value);
  },
};

// Shared tags field config: the "tags-editor" custom control renders a chips input
// with autocomplete of existing catalog tags in add/edit; the list shows the names.
const tagsEditField = {
  title: "Tags",
  type: "json",
  tooltip: "Free-form labels for filtering (vegetarian, spicy, ...).",
  options: {
    name: "tags-editor",
  },
};
const tagsListField = {
  title: "Tags",
  displayModifier(value: unknown) {
    return summarizeTags(value);
  },
};

// Adminizer v5 accepts object field configs only. Keep technical fields out of
// CRUD screens.
const hiddenField = { visible: false };
const hiddenFilter = (title: string) => ({ visible: false, title });

/**
 * Only the `shown` fields of a model, in this order. Adminizer shows every attribute of a model it
 * is not told to hide, hence the rest are hidden by name.
 */
function onlyFields(model: string, shown: Record<string, object>) {
  const all = [...Object.keys(require(`../../../models/${model}`).attributes), "createdAt", "updatedAt"];
  return { ...shown, ...Object.fromEntries(all.filter((key) => !(key in shown)).map((key) => [key, { visible: false }])) };
}

/**
 * Enables Adminizer list filters for a model, allowing only the specified simple fields.
 * Adminizer's filter-fields endpoint reads `excludeFromFilters` (ignoring `includeFields` and
 * `visible: false`), so every other attribute of the model is excluded explicitly.
 */
function onlyFilterFields(model: string, allowed: string[]) {
  const all = [...Object.keys(require(`../../../models/${model}`).attributes), "createdAt", "updatedAt"];
  const keep = new Set(allowed);
  return {
    enabled: true,
    excludeFromFilters: all.filter((key) => !keep.has(key)),
  };
}

/** A date of a list as the restaurant reads it, "07.12.2026 21:15": the process runs in its timezone. */
const listDate = (title: string, filterableDatetime = true) => ({
  title,
  ...(filterableDatetime ? { type: "datetime" } : {}),
  displayModifier(value: unknown) {
    if (value === null || value === undefined || value === "" || value === "0") return "";
    const raw = typeof value === "number" || /^\d+$/.test(String(value)) ? Number(value) : String(value);
    const date = new Date(raw);
    if (Number.isNaN(date.getTime())) return String(value);
    const two = (n: number) => String(n).padStart(2, "0");
    return `${two(date.getDate())}.${two(date.getMonth() + 1)}.${date.getFullYear()} ${two(date.getHours())}:${two(date.getMinutes())}`;
  },
});

const phoneText = (phone: any) => (phone?.number ? `+${String(phone.code ?? "").replace(/^\+/, "")}${phone.number}` : "");

/** Human-readable customer label for populated `user` relations in lists. */
const userText = (user: any) => {
  if (!user) return "";
  if (typeof user !== "object") return String(user);
  const fullName = [user.firstName, user.lastName].filter(Boolean).join(" ").trim();
  const phone = phoneText(user.phone);
  return [fullName, phone].filter(Boolean).join(", ") || user.email || user.id || "";
};

const SERVICE_TYPE_TITLES: Record<string, string> = { delivery: "Доставка", pickup: "Самовывоз", "dine-in": "В зале" };

const ADDRESS_TYPE_OPTIONS: Record<string, string> = {
  district: "District",
  quarter: "Quarter",
  ward: "Ward",
  commune: "Commune",
  street: "Street",
  alley: "Alley",
  house: "House",
  building: "Building",
  entrance: "Entrance",
  unit: "Unit",
  range: "House range",
  place: "Place (address)",
};
const ADDRESS_TYPE_TITLES: Record<string, string> = {
  district: "Район",
  quarter: "Квартал",
  ward: "Микрорайон",
  commune: "Посёлок",
  street: "Улица",
  alley: "Переулок",
  house: "Дом",
  building: "Корпус / строение",
  entrance: "Подъезд",
  unit: "Помещение",
  range: "Диапазон домов",
  place: "Объект",
};

const PAYMENT_TYPE_OPTIONS: Record<string, string> = {
  internal: "Internal",
  external: "External",
  promise: "On delivery",
  dummy: "Test (dummy)",
};
const PAYMENT_TYPE_TITLES: Record<string, string> = {
  internal: "Внутренний",
  external: "Внешний",
  promise: "При получении",
  dummy: "Тестовый",
};

/** Readable option label for a customer's bonus program membership in association controls. */
const formatBonusMembershipOption = (record: any) => {
  if (!record || typeof record !== "object") return String(record ?? "");
  const program = typeof record.bonusProgram === "object" ? record.bonusProgram?.name : record.bonusProgram;
  const balance = record.balance !== undefined && record.balance !== null ? String(record.balance) : "0";
  const status = record.isDeleted ? "удалена" : record.isActive ? "активна" : "неактивна";
  return [program || "Бонусная программа", `баланс: ${balance}`, status].filter(Boolean).join(" · ");
};

/** Readable option label for a customer's saved delivery address in association controls. */
const formatLocationOption = (record: any) => {
  if (!record || typeof record !== "object") return String(record ?? "");
  const base = record.formatted || record.name || record.id || "";
  const details = [
    record.apartment ? `кв. ${record.apartment}` : "",
    record.entrance ? `подъезд ${record.entrance}` : "",
    record.floor ? `этаж ${record.floor}` : "",
  ].filter(Boolean).join(", ");
  const prefix = record.isDefault ? "★ " : "";
  return `${prefix}${details ? `${base} (${details})` : base}`;
};

/**
 * The kitchens of an order are ids, and a list hands `displayModifier` the value only: their titles
 * come from a copy of the places, read again in the background once it is a minute old.
 */
let placeTitles = new Map<string, string>();
let placeTitlesReadAt = 0;
function readPlaceTitles() {
  placeTitlesReadAt = Date.now();
  Place.find!({})
    .then((places) => { placeTitles = new Map(places.map((place) => [place.id, place.title])); })
    .catch((error) => sails.log.warn("Adminpanel > order list: the titles of the kitchens are not read", error));
}
// Read at the start too, so the first list after it shows titles, not ids
sails.on("lifted", readPlaceTitles);
function kitchenTitles(ids: unknown): string {
  if (Date.now() - placeTitlesReadAt > 60_000) readPlaceTitles();
  return Array.isArray(ids) ? ids.map((id) => placeTitles.get(id) ?? id).join(", ") : "";
}

// A dish with variants (`interfaces/Variants.ts`): the "variants-editor" custom control holds the
// attributes and the list of variants in add/edit; the list shows how many variants a dish has.
const variantsEditField = {
  title: "Variants",
  type: "json",
  tooltip: "A size, a crust, a number of pieces: each combination is a variant with its own price, stock and pictures.",
  options: {
    name: "variants-editor",
  },
};
const variantsListField = {
  title: "Variants",
  displayModifier(value: any) {
    return value?.mappings?.length ? String(value.mappings.length) : "";
  },
};

/**
 * The form of one variant: what a variant has of its own. The name is built of the box and of the
 * values; the group, the hours, the tags, the modifiers and the rest of what a variant shares come
 * from the box at each save of it; the page and its SEO are the box's - none of those is here.
 * Adminizer shows every attribute of a model it is not told to hide, hence the full list.
 */
function variantFormFields() {
  const product: Record<string, any> = ProductConfig.fields;
  const own = [
    "weight", "description", "images",
    "energyAmount", "energyFullAmount", "proteinAmount", "proteinFullAmount", "fatAmount", "fatFullAmount",
    "carbohydrateAmount", "carbohydrateFullAmount", "fiberAmount", "fiberFullAmount",
  ];
  return onlyFields("Dish", {
    name: { title: "Name", disabled: true, tooltip: "Built of the name of the dish and of the values of the variant." },
    price: { title: "Price" },
    enable: { title: "Enable", tooltip: "Switched off, the variant cannot be chosen; the dish stays in the menu with its other variants." },
    ...Object.fromEntries(own.map((key) => [key, product[key]])),
  });
}

export const models = {
  Customer: {
    title: "Customers",
    model: "user",
    icon: "person",
    titleField: "firstName",
    filters: onlyFilterFields("User", ["firstName", "lastName", "email", "orderCount", "verified", "isDeleted", "createdAt"]),
    fields: {
      orderCount: { inlineEditable: false },
      verified: { title: "Phone verified" },
      isDeleted: { title: "Deleted" },
    },
    list: {
      fields: onlyFields("User", {
        firstName: { title: "First name" },
        lastName: { title: "Last name" },
        phone: { title: "Phone", displayModifier: phoneText },
        email: { title: "Email" },
        orderCount: { title: "Order count" },
        createdAt: listDate("Created"),
        verified: hiddenFilter("Phone verified"),
        isDeleted: hiddenFilter("Deleted"),
      }),
    },
    edit: {
      fields: onlyFields("User", {
        firstName: {
          title: "First name",
          tooltip: "Customer first name.",
        },
        lastName: {
          title: "Last name",
          tooltip: "Customer last name.",
        },
        phone: {
          title: "Phone",
          type: "json",
          disabled: true,
          tooltip: "Primary phone number linked to the account (managed by auth identities).",
        },
        verified: {
          title: "Phone verified",
          disabled: true,
          tooltip: "Whether the customer's phone number has been verified.",
        },
        email: {
          title: "Email",
          tooltip: "Customer contact email address.",
        },
        birthday: {
          title: "Birthday",
          tooltip: "Date of birth in YYYY-MM-DD format.",
        },
        orderCount: {
          title: "Order count",
          disabled: true,
          tooltip: "Total number of orders placed by the customer.",
        },
        bonusProgram: {
          title: "Bonus programs",
          displayModifier: formatBonusMembershipOption,
          tooltip: "Customer memberships in bonus programs. Use the link icon to open or edit a membership.",
        },
        locations: {
          title: "Saved addresses",
          displayModifier: formatLocationOption,
          tooltip: "Delivery addresses saved by the customer. Use the link icon to open or edit an address.",
        },
        isDeleted: {
          title: "Deleted",
          tooltip: "Soft-deleted customer account cannot log in.",
        },
        customFields: {
          title: "Custom fields",
          type: "json",
          tooltip: "Custom profile fields filled by the customer.",
        },
        customData: {
          title: "Custom data",
          type: "json",
          disabled: true,
          tooltip: "Additional metadata attached by modules or integrations.",
        },
      }),
      entityModifier(data: Record<string, unknown>) {
        // Strip read-only projections and 1-to-many child collections (whose `user` FK is required
        // in Waterline; child records are edited or created directly through their own relation drawer).
        const next = { ...data };
        for (const key of ["phone", "verified", "orderCount", "customData", "bonusProgram", "locations"]) {
          delete next[key];
        }
        return next;
      },
    },
    add: {
      fields: onlyFields("User", {
        firstName: {
          title: "First name",
          tooltip: "Customer first name.",
        },
        lastName: {
          title: "Last name",
          tooltip: "Customer last name.",
        },
        phone: {
          title: "Phone",
          type: "json",
          tooltip: "Phone object with country code and number, e.g. {\"code\": \"+7\", \"number\": \"9001234567\"}.",
        },
        email: {
          title: "Email",
          tooltip: "Customer contact email address.",
        },
        birthday: {
          title: "Birthday",
          tooltip: "Date of birth in YYYY-MM-DD format.",
        },
        isDeleted: {
          title: "Deleted",
          tooltip: "Soft-deleted customer account cannot log in.",
        },
        customFields: {
          title: "Custom fields",
          type: "json",
          tooltip: "Custom profile fields filled by the customer.",
        },
      }),
    },
  },
  dish: {
    model: 'dish',
    // `DishVariant` below is a second page over the same model.
    primary: true,
    title: 'Products',
    icon: 'restaurant_menu',
    filters: onlyFilterFields("Dish", ["name", "price", "weight", "enable", "visible", "isDeleted", "rmsId", "code"]),
    fields: {
      price: { inlineEditable: false },
      weight: { inlineEditable: false },
      rmsId: { inlineEditable: false },
      visible: { title: "Visible" },
      isDeleted: { title: "Deleted" },
      code: { title: "Code" },
    },
    list: {
      where: { parentId: null },
      fields: onlyFields("Dish", {
        name: { title: "Product name" },
        price: { title: "Price" },
        weight: { title: "Weight, g" },
        parentGroup: { title: "Section" },
        enable: { title: "Enabled" },
        variants: variantsListField,
        tags: tagsListField,
        rmsId: { title: "ERP code" },
        visible: hiddenFilter("Visible"),
        isDeleted: hiddenFilter("Deleted"),
        code: hiddenFilter("Code"),
      }),
    },
    edit: {
      ...ProductConfig.edit(),
      fields: {
        ...ProductConfig.edit().fields,
        worktime: worktimeEditField,
        modifiers: modifiersEditField,
        tags: tagsEditField,
        variants: variantsEditField,
      },
    },
    add: {
      ...ProductConfig.add(),
      fields: {
        ...ProductConfig.add().fields,
        worktime: worktimeEditField,
        modifiers: modifiersEditField,
        tags: tagsEditField,
        variants: variantsEditField,
      },
    },
  },
  // The short form of a variant of a dish (`interfaces/Variants.ts`), opened from the "Variants"
  // control of its box in a side panel. The same model: a variant is a dish. Not in the
  // navigation, no list, no adding and no deleting - the save of the box makes and deletes its
  // variants.
  DishVariant: {
    model: 'dish',
    title: 'Variant of a product',
    navbar: { visible: false },
    list: false,
    add: false,
    remove: false,
    edit: { fields: variantFormFields() },
  },
  DishGroup: {
    model: 'group',
    title: 'Groups',
    icon: 'group',
    filters: onlyFilterFields("Group", ["name", "enable", "visible", "isDeleted", "rmsId"]),
    fields: {
      sortOrder: { inlineEditable: false },
      rmsId: { inlineEditable: false },
    },
    list: {
      fields: onlyFields("Group", {
        name: { title: "Group name" },
        parentGroup: { title: "Parent group" },
        sortOrder: { title: "Sorting order" },
        enable: { title: "Enabled" },
        visible: { title: "Visible" },
        isDeleted: { title: "Deleted" },
        worktime: worktimeListField,
        rmsId: { title: "ERP code" },
      }),
    },
    edit: GroupConfig.edit(),
    add: GroupConfig.add(),
  },
  order: {
    model: 'order',
    title: 'Orders',
    icon: 'shopping_cart',
    filters: onlyFilterFields("Order", ["shortId", "state", "serviceType", "paid", "total", "problem", "rmsOrderNumber", "createdAt"]),
    fields: {
      shortId: { inlineEditable: false },
      state: { inlineEditable: false, type: "select", isIn: ORDER_STATE_OPTIONS },
      serviceType: { inlineEditable: false, type: "select", isIn: SERVICE_TYPE_OPTIONS },
      total: { inlineEditable: false },
      paid: { inlineEditable: false },
      problem: { title: "Problem" },
      rmsOrderNumber: { title: "ERP order number" },
    },
    list: {
      fields: onlyFields("Order", {
        shortId: { title: "Order number" },
        createdAt: listDate("Created"),
        state: { title: "Status", type: "select", isIn: ORDER_STATE_OPTIONS },
        total: { title: "Total" },
        customer: {
          title: "Customer",
          displayModifier: (customer: any) => [customer?.name, phoneText(customer?.phone)].filter(Boolean).join(", "),
        },
        serviceType: { title: "Service type", type: "select", isIn: SERVICE_TYPE_OPTIONS, displayModifier: (type: string) => SERVICE_TYPE_TITLES[type] ?? type },
        cookingPoints: { title: "Kitchen", displayModifier: kitchenTitles },
        paid: { title: "Paid" },
        problem: hiddenFilter("Problem"),
        rmsOrderNumber: hiddenFilter("ERP order number"),
      }),
    },
    edit: OrderConfig.edit(),
  },
  userdevice: {
    model: 'userdevice',
    title: 'User Devices',
    icon: 'devices',
    navbar: { visible: false },
    remove: false,
    list: {
      fields: {
        id: true,
        name: true,
        userAgent: true,
        isLoggedIn: true,
        user: true,
        lastIP: true,
        loginTime: {
          title: 'Login Time',
          displayModifier(v: any) {
            return v ? new Date(v).toLocaleString() : '';
          }
        },
        lastActivity: {
          title: 'Last Activity',
          displayModifier(v: any) {
            return v ? new Date(v).toLocaleString() : '';
          }
        },
        sessionId: hiddenField,
        customData: hiddenField,
        notificationToken: hiddenField,
        createdAt: true,
        updatedAt: hiddenField,
      }
    },
    edit: {
      fields: {
        id: { disabled: true },
        name: true,
        userAgent: true,
        isLoggedIn: true,
        user: true,
        lastIP: true,
        loginTime: { title: 'Login Time', disabled: true },
        lastActivity: { title: 'Last Activity', disabled: true },
        sessionId: hiddenField,
        customData: { title: 'Custom Data', type: 'json', disabled: true },
        notificationToken: { title: 'Notification Token', type: 'json', disabled: true },
        createdAt: hiddenField,
        updatedAt: hiddenField,
      }
    },
  },
  bonusprogram: {
    model: 'bonusprogram',
    title: 'Bonus programs',
    icon: 'card_giftcard',
    fields: {
      adapter: { inlineEditable: false },
      exchangeRate: { inlineEditable: false },
      coveragePercentage: { inlineEditable: false },
      sortOrder: { inlineEditable: false },
    },
    list: {
      fields: onlyFields("BonusProgram", {
        name: { title: "Program name" },
        adapter: { title: "Adapter" },
        enable: { title: "Enabled" },
        automaticUserRegistration: { title: "Auto registration" },
        exchangeRate: { title: "Exchange rate" },
        coveragePercentage: { title: "Max coverage, %" },
        sortOrder: { title: "Sorting order" },
      }),
    },
    edit: {
      fields: onlyFields("BonusProgram", {
        name: {
          title: "Program name",
          tooltip: "Bonus program title shown to customers.",
        },
        enable: {
          title: "Enabled",
          tooltip: "Whether this bonus program is active on the storefront.",
        },
        automaticUserRegistration: {
          title: "Auto registration",
          tooltip: "Automatically enroll new customers in this bonus program.",
        },
        exchangeRate: {
          title: "Exchange rate",
          tooltip: "Conversion rate between bonus points and order currency.",
        },
        coveragePercentage: {
          title: "Max coverage, %",
          tooltip: "Maximum share of an order payable with bonuses (0..1, e.g. 0.5 = 50%; entering 50 converts to 0.5).",
        },
        decimals: {
          title: "Decimals",
          tooltip: "Number of decimal places for bonus balances.",
        },
        sortOrder: {
          title: "Sorting order",
          tooltip: "Display order among bonus programs.",
        },
        description: {
          title: "Description",
          type: "text",
          tooltip: "Short description of the bonus program rules.",
        },
        iconLink: {
          title: "Icon link",
          tooltip: "URL of the bonus program icon.",
        },
        detailInfoLink: {
          title: "Details link",
          tooltip: "URL to a page with full bonus program terms.",
        },
        adapter: {
          title: "Adapter",
          disabled: true,
          tooltip: "Technical adapter code linking this record to a bonus module.",
        },
        externalId: {
          title: "External ID",
          disabled: true,
          tooltip: "Program identifier in the external loyalty system.",
        },
        customData: {
          title: "Custom data",
          type: "json",
          disabled: true,
          tooltip: "Additional metadata attached by modules or integrations.",
        },
      }),
    },
    add: {
      fields: onlyFields("BonusProgram", {
        name: {
          title: "Program name",
          tooltip: "Bonus program title shown to customers.",
        },
        adapter: {
          title: "Adapter",
          tooltip: "Technical adapter code linking this record to a bonus module.",
        },
        enable: {
          title: "Enabled",
          tooltip: "Whether this bonus program is active on the storefront.",
        },
        automaticUserRegistration: {
          title: "Auto registration",
          tooltip: "Automatically enroll new customers in this bonus program.",
        },
        exchangeRate: {
          title: "Exchange rate",
          tooltip: "Conversion rate between bonus points and order currency.",
        },
        coveragePercentage: {
          title: "Max coverage, %",
          tooltip: "Maximum share of an order payable with bonuses (0..1, e.g. 0.5 = 50%; entering 50 converts to 0.5).",
        },
        decimals: {
          title: "Decimals",
          tooltip: "Number of decimal places for bonus balances.",
        },
        sortOrder: {
          title: "Sorting order",
          tooltip: "Display order among bonus programs.",
        },
        description: {
          title: "Description",
          type: "text",
          tooltip: "Short description of the bonus program rules.",
        },
        iconLink: {
          title: "Icon link",
          tooltip: "URL of the bonus program icon.",
        },
        detailInfoLink: {
          title: "Details link",
          tooltip: "URL to a page with full bonus program terms.",
        },
        externalId: {
          title: "External ID",
          tooltip: "Program identifier in the external loyalty system.",
        },
      }),
    },
  },
  userbonusprogram: {
    model: 'userbonusprogram',
    title: 'User bonusprograms',
    icon: 'loyalty',
    filters: onlyFilterFields("UserBonusProgram", ["balance", "isActive", "isDeleted", "externalCustomerId", "externalId"]),
    fields: {
      balance: { inlineEditable: false },
      externalCustomerId: { inlineEditable: false },
      externalId: { title: "External ID" },
    },
    list: {
      fields: onlyFields("UserBonusProgram", {
        user: { title: "Customer", displayModifier: userText },
        bonusProgram: { title: "Bonus program" },
        balance: { title: "Balance" },
        isActive: { title: "Active" },
        isDeleted: { title: "Deleted" },
        externalCustomerId: { title: "External customer ID" },
        syncedToTime: listDate("Synced at", false),
        externalId: hiddenFilter("External ID"),
      }),
    },
    edit: {
      fields: onlyFields("UserBonusProgram", {
        user: {
          title: "Customer",
          disabled: true,
          displayModifier: userText,
          tooltip: "Customer participating in the bonus program.",
        },
        bonusProgram: {
          title: "Bonus program",
          disabled: true,
          tooltip: "Bonus program this membership belongs to.",
        },
        balance: {
          title: "Balance",
          tooltip: "Current bonus point balance of the customer.",
        },
        isActive: {
          title: "Active",
          tooltip: "Whether the customer can earn and spend bonuses in this program.",
        },
        isDeleted: {
          title: "Deleted",
          tooltip: "Customer has left this bonus program.",
        },
        externalCustomerId: {
          title: "External customer ID",
          disabled: true,
          tooltip: "Customer identifier in the external loyalty system.",
        },
        externalId: {
          title: "External ID",
          disabled: true,
          tooltip: "Membership identifier in the external loyalty system.",
        },
        syncedToTime: {
          title: "Synced at",
          disabled: true,
          tooltip: "Timestamp of the last balance synchronization with the external system.",
        },
        customData: {
          title: "Custom data",
          type: "json",
          disabled: true,
          tooltip: "Additional metadata attached by modules or integrations.",
        },
      }),
    },
    add: {
      fields: onlyFields("UserBonusProgram", {
        user: {
          title: "Customer",
          displayModifier: userText,
          tooltip: "Customer participating in the bonus program.",
        },
        bonusProgram: {
          title: "Bonus program",
          tooltip: "Bonus program this membership belongs to.",
        },
        balance: {
          title: "Balance",
          tooltip: "Current bonus point balance of the customer.",
        },
        isActive: {
          title: "Active",
          tooltip: "Whether the customer can earn and spend bonuses in this program.",
        },
        isDeleted: {
          title: "Deleted",
          tooltip: "Customer has left this bonus program.",
        },
        externalCustomerId: {
          title: "External customer ID",
          tooltip: "Customer identifier in the external loyalty system.",
        },
        externalId: {
          title: "External ID",
          tooltip: "Membership identifier in the external loyalty system.",
        },
      }),
    },
  },
  userbonustransaction: {
    model: 'userbonustransaction',
    title: 'Userbonus transactions',
    icon: 'swap_horiz',
    add: false,
    remove: false,
    filters: onlyFilterFields("UserBonusTransaction", ["amount", "isNegative", "canceled", "isStable", "comment", "group", "externalId", "createdAt"]),
    fields: {
      amount: { inlineEditable: false },
      isNegative: { inlineEditable: false },
      comment: { inlineEditable: false },
      canceled: { inlineEditable: false },
      isStable: { title: "Confirmed" },
      group: { title: "Group" },
      externalId: { title: "External ID" },
    },
    list: {
      fields: onlyFields("UserBonusTransaction", {
        user: { title: "Customer", displayModifier: userText },
        bonusProgram: { title: "Bonus program" },
        amount: { title: "Bonus amount" },
        isNegative: { title: "Write-off" },
        comment: { title: "Comment" },
        canceled: { title: "Canceled" },
        time: listDate("Transaction time", false),
        createdAt: listDate("Created"),
        isStable: hiddenFilter("Confirmed"),
        group: hiddenFilter("Group"),
        externalId: hiddenFilter("External ID"),
      }),
    },
    edit: {
      fields: onlyFields("UserBonusTransaction", {
        user: {
          title: "Customer",
          disabled: true,
          displayModifier: userText,
          tooltip: "Customer whose bonus balance was affected.",
        },
        bonusProgram: {
          title: "Bonus program",
          disabled: true,
          tooltip: "Bonus program this transaction belongs to.",
        },
        amount: {
          title: "Bonus amount",
          disabled: true,
          tooltip: "Number of bonus points credited or debited.",
        },
        isNegative: {
          title: "Write-off",
          disabled: true,
          tooltip: "Enabled for bonus write-offs (spending); disabled for accruals.",
        },
        comment: {
          title: "Comment",
          type: "text",
          disabled: true,
          tooltip: "Reason or description of the bonus transaction.",
        },
        canceled: {
          title: "Canceled",
          disabled: true,
          tooltip: "Whether this transaction was canceled.",
        },
        isStable: {
          title: "Confirmed",
          disabled: true,
          tooltip: "Transaction was confirmed by the bonus adapter without errors.",
        },
        isDeleted: {
          title: "Deleted",
          disabled: true,
          tooltip: "Whether this transaction is marked as deleted.",
        },
        group: {
          title: "Group",
          disabled: true,
          tooltip: "Grouping label or badge for the transaction.",
        },
        time: {
          title: "Transaction time",
          disabled: true,
          tooltip: "UTC timestamp when the transaction occurred.",
        },
        externalId: {
          title: "External ID",
          disabled: true,
          tooltip: "Transaction identifier in the external loyalty system.",
        },
        customData: {
          title: "Custom data",
          type: "json",
          disabled: true,
          tooltip: "Additional metadata attached by modules or integrations.",
        },
      }),
    },
  },
  // These models are relation targets of Customer's technical fields. Adminizer
  // resolves associations before it applies `visible: false`, so register them
  // without exposing standalone CRUD items in the navigation.
  CustomerOrderHistory: {
    model: 'userorderhistory',
    title: 'Customer order history',
    navbar: { visible: false },
  },
  CustomerLocation: {
    model: 'userlocation',
    title: 'Customer locations',
    titleField: 'formatted',
    navbar: { visible: false },
    edit: {
      fields: onlyFields("UserLocation", {
        user: {
          title: "Customer",
          disabled: true,
          displayModifier: userText,
          tooltip: "Customer who owns this saved address.",
        },
        name: {
          title: "Address label",
          tooltip: "Short label shown to the customer (defaults to the full address).",
        },
        formatted: {
          title: "Formatted address",
          tooltip: "Full formatted delivery address string.",
        },
        city: {
          title: "City",
          tooltip: "City name of the delivery address.",
        },
        home: {
          title: "House",
          tooltip: "House or building number.",
        },
        housing: {
          title: "Building",
          tooltip: "Housing or building suffix.",
        },
        apartment: {
          title: "Apartment",
          tooltip: "Apartment or office number.",
        },
        entrance: {
          title: "Entrance",
          tooltip: "Entrance number.",
        },
        floor: {
          title: "Floor",
          tooltip: "Floor number.",
        },
        doorphone: {
          title: "Doorphone",
          tooltip: "Intercom / doorphone code.",
        },
        comment: {
          title: "Comment",
          type: "text",
          tooltip: "Delivery instructions for the courier.",
        },
        isDefault: {
          title: "Default address",
          tooltip: "Whether this address is selected by default for the customer.",
        },
        coordinate: {
          title: "Coordinates",
          type: "json",
          tooltip: "Geographic coordinates (latitude and longitude) of the address.",
        },
        customData: {
          title: "Custom data",
          type: "json",
          disabled: true,
          tooltip: "Additional metadata attached by modules or integrations.",
        },
      }),
    },
    add: {
      fields: onlyFields("UserLocation", {
        user: {
          title: "Customer",
          displayModifier: userText,
          tooltip: "Customer who owns this saved address.",
        },
        name: {
          title: "Address label",
          tooltip: "Short label shown to the customer (defaults to the full address).",
        },
        formatted: {
          title: "Formatted address",
          tooltip: "Full formatted delivery address string.",
        },
        city: {
          title: "City",
          tooltip: "City name of the delivery address.",
        },
        home: {
          title: "House",
          tooltip: "House or building number.",
        },
        housing: {
          title: "Building",
          tooltip: "Housing or building suffix.",
        },
        apartment: {
          title: "Apartment",
          tooltip: "Apartment or office number.",
        },
        entrance: {
          title: "Entrance",
          tooltip: "Entrance number.",
        },
        floor: {
          title: "Floor",
          tooltip: "Floor number.",
        },
        doorphone: {
          title: "Doorphone",
          tooltip: "Intercom / doorphone code.",
        },
        comment: {
          title: "Comment",
          type: "text",
          tooltip: "Delivery instructions for the courier.",
        },
        isDefault: {
          title: "Default address",
          tooltip: "Whether this address is selected by default for the customer.",
        },
        coordinate: {
          title: "Coordinates",
          type: "json",
          tooltip: "Geographic coordinates (latitude and longitude) of the address.",
        },
      }),
    },
  },
  ExternalIdentity: {
    model: 'authidentity',
    title: 'External identities',
    navbar: { visible: false },
  },
  OrderDish: {
    model: 'orderdish',
    title: 'Order dishes',
    navbar: { visible: false },
    list: false,
    add: false,
    edit: false,
    remove: false,
  },
  OrderPromotionCode: {
    model: 'promotioncode',
    title: 'Promo code',
    titleField: 'code',
    navbar: { visible: false },
    list: false,
    add: false,
    edit: false,
    remove: false,
  },
  // Promotion & PromotionCode bare CRUD pages are replaced by the Marketing module
  // (Promo codes + Promotions), registered in hook/bindAdminpanel.ts.
  place: {
    model: 'place',
    title: 'Places',
    icon: 'place',
    fields: {
      rmsId: { inlineEditable: false },
    },
    list: {
      fields: onlyFields("Place", {
        title: { title: "Place name" },
        address: { title: "Address" },
        city: { title: "City" },
        phone: { title: "Phone" },
        enable: { title: "Enabled" },
        worktime: worktimeListField,
        rmsId: { title: "ERP code" },
      }),
    },
    edit: {
      fields: onlyFields("Place", {
        title: {
          title: "Place name",
          tooltip: "Restaurant, kitchen, or pickup point name.",
        },
        city: {
          title: "City",
          tooltip: "City this point belongs to.",
        },
        address: {
          title: "Address",
          tooltip: "Street address of the point.",
        },
        phone: {
          title: "Phone",
          tooltip: "Contact phone number of this point.",
        },
        enable: {
          title: "Enabled",
          tooltip: "Whether this point is active and accepts orders.",
        },
        isCookingPoint: {
          title: "Cooking point",
          tooltip: "Whether this point prepares delivery and pickup orders.",
        },
        isPickupPoint: {
          title: "Pickup point",
          tooltip: "Whether customers can pick up orders at this point.",
        },
        hasDiningArea: {
          title: "Dining area",
          tooltip: "Whether this point has a dining room for dine-in orders.",
        },
        order: {
          title: "Sorting order",
          tooltip: "Display order of this point in lists.",
        },
        worktime: worktimeEditField,
        coordinate: {
          title: "Coordinates",
          type: "json",
          tooltip: "Geographic coordinates ({ lat, lon }) used for delivery routing.",
        },
        rmsId: {
          title: "ERP code",
          disabled: true,
          tooltip: "Point or terminal identifier in the external ERP/RMS.",
        },
        customData: {
          title: "Custom data",
          type: "json",
          disabled: true,
          tooltip: "Additional metadata attached by modules or integrations.",
        },
      }),
    },
    add: {
      fields: onlyFields("Place", {
        title: {
          title: "Place name",
          tooltip: "Restaurant, kitchen, or pickup point name.",
        },
        city: {
          title: "City",
          tooltip: "City this point belongs to.",
        },
        address: {
          title: "Address",
          tooltip: "Street address of the point.",
        },
        phone: {
          title: "Phone",
          tooltip: "Contact phone number of this point.",
        },
        enable: {
          title: "Enabled",
          tooltip: "Whether this point is active and accepts orders.",
        },
        isCookingPoint: {
          title: "Cooking point",
          tooltip: "Whether this point prepares delivery and pickup orders.",
        },
        isPickupPoint: {
          title: "Pickup point",
          tooltip: "Whether customers can pick up orders at this point.",
        },
        hasDiningArea: {
          title: "Dining area",
          tooltip: "Whether this point has a dining room for dine-in orders.",
        },
        order: {
          title: "Sorting order",
          tooltip: "Display order of this point in lists.",
        },
        worktime: worktimeEditField,
        coordinate: {
          title: "Coordinates",
          type: "json",
          tooltip: "Geographic coordinates ({ lat, lon }) used for delivery routing.",
        },
        rmsId: {
          title: "ERP code",
          tooltip: "Point or terminal identifier in the external ERP/RMS.",
        },
      }),
    },
  },
  address: {
    model: 'address',
    title: 'Addresses',
    icon: 'location_on',
    filters: onlyFilterFields("Address", ["name", "type", "externalId"]),
    fields: {
      type: { inlineEditable: false, type: "select", isIn: ADDRESS_TYPE_OPTIONS },
      externalId: { inlineEditable: false },
      // A house a geocoder found, kept so it is not paid for twice: the operator
      // tells it from ours here and deletes a wrong one like any row.
      cache: { title: 'Found by a geocoder' },
    },
    list: {
      fields: onlyFields("Address", {
        name: { title: "Address name" },
        type: {
          title: "Address type",
          type: "select",
          isIn: ADDRESS_TYPE_OPTIONS,
          displayModifier: (value: string) => ADDRESS_TYPE_TITLES[value] ?? value,
        },
        city: { title: "City" },
        parent: { title: "Parent" },
        cache: {
          title: "Found by a geocoder",
          displayModifier: (value: unknown) => (value ? "Да" : "Нет"),
        },
        externalId: { title: "External ID" },
      }),
      // The catalog arrives by the thousand, so the list toolbar carries the
      // way to load one. Adminizer's global list actions are links, so the
      // button goes to a form — the `addresses` module route, which also asks
      // which city the file describes (the list shows every city at once).
      actions: {
        global: [
          {
            id: 'addresses-upload',
            title: 'Addresses from a file',
            link: `${sails.config.adminpanel.routePrefix}/addresses-upload`,
            type: 'self',
            icon: 'upload_file',
            accessRightsToken: 'addresses-manage',
          },
        ],
      },
    },
    edit: {
      fields: onlyFields("Address", {
        name: {
          title: "Address name",
          tooltip: "Display name of the address node (street name, house number, etc.).",
        },
        type: {
          title: "Address type",
          type: "select",
          isIn: ADDRESS_TYPE_OPTIONS,
          tooltip: "Hierarchy level of this address node (street, house, district, etc.).",
        },
        city: {
          title: "City",
          tooltip: "City catalog this address belongs to.",
        },
        parent: {
          title: "Parent",
          tooltip: "Parent address node (e.g. street for a house). Empty for top-level nodes.",
        },
        names: {
          title: "Alternative names",
          type: "json",
          tooltip: "Aliases, former names, or spelling variants used during address search.",
        },
        point: {
          title: "Coordinates",
          type: "json",
          tooltip: "Point coordinates ({ lat, lon }) for houses and delivery points.",
        },
        lo: {
          title: "Range start",
          tooltip: "First house number for a range node (leave empty for non-range types).",
        },
        hi: {
          title: "Range end",
          tooltip: "Last house number for a range node (leave empty for non-range types).",
        },
        externalId: {
          title: "External ID",
          disabled: true,
          tooltip: "Street or address identifier in the external ERP/RMS.",
        },
        cache: {
          title: "Found by a geocoder",
          type: "json",
          disabled: true,
          tooltip: "Geocoder metadata if this address was cached automatically.",
        },
      }),
    },
    add: {
      fields: onlyFields("Address", {
        name: {
          title: "Address name",
          tooltip: "Display name of the address node (street name, house number, etc.).",
        },
        type: {
          title: "Address type",
          type: "select",
          isIn: ADDRESS_TYPE_OPTIONS,
          tooltip: "Hierarchy level of this address node (street, house, district, etc.).",
        },
        city: {
          title: "City",
          tooltip: "City catalog this address belongs to.",
        },
        parent: {
          title: "Parent",
          tooltip: "Parent address node (e.g. street for a house). Empty for top-level nodes.",
        },
        names: {
          title: "Alternative names",
          type: "json",
          tooltip: "Aliases, former names, or spelling variants used during address search.",
        },
        point: {
          title: "Coordinates",
          type: "json",
          tooltip: "Point coordinates ({ lat, lon }) for houses and delivery points.",
        },
        lo: {
          title: "Range start",
          tooltip: "First house number for a range node (leave empty for non-range types).",
        },
        hi: {
          title: "Range end",
          tooltip: "Last house number for a range node (leave empty for non-range types).",
        },
        externalId: {
          title: "External ID",
          tooltip: "Street or address identifier in the external ERP/RMS.",
        },
      }),
    },
  },
  // A city is what an address is resolved in, what a zone belongs to and what a
  // map link is pasted for; none of that could be reached without one.
  city: {
    model: 'city',
    title: 'Cities',
    icon: 'location_city',
    fields: {
      slug: { inlineEditable: false },
      boundingBox: hiddenField,
    },
    list: {
      fields: onlyFields("City", {
        name: { title: "City name" },
        slug: { title: "City slug" },
        places: { title: "Places" },
      }),
    },
    edit: {
      fields: onlyFields("City", {
        name: {
          title: "City name",
          tooltip: "City name shown on the storefront.",
        },
        slug: {
          title: "City slug",
          tooltip: "URL-friendly city identifier.",
        },
        url: {
          title: "Backend URL",
          tooltip: "Backend base URL for this city in multi-city installations (empty on single-server setup).",
        },
        isDeleted: {
          title: "Deleted",
          tooltip: "Soft-deleted city is hidden from the storefront.",
        },
        externalId: {
          title: "External ID",
          disabled: true,
          tooltip: "City identifier in the external ERP/RMS.",
        },
        customData: {
          title: "Custom data",
          type: "json",
          disabled: true,
          tooltip: "Additional metadata attached by modules or integrations.",
        },
      }),
    },
    add: {
      fields: onlyFields("City", {
        name: {
          title: "City name",
          tooltip: "City name shown on the storefront.",
        },
        slug: {
          title: "City slug",
          tooltip: "URL-friendly city identifier.",
        },
        url: {
          title: "Backend URL",
          tooltip: "Backend base URL for this city in multi-city installations (empty on single-server setup).",
        },
        isDeleted: {
          title: "Deleted",
          tooltip: "Soft-deleted city is hidden from the storefront.",
        },
        externalId: {
          title: "External ID",
          tooltip: "City identifier in the external ERP/RMS.",
        },
      }),
    },
  },
  paymentMethod: {
    model: 'paymentmethod',
    title: 'Payment method',
    icon: 'payment',
    fields: {
      type: { inlineEditable: false, type: "select", isIn: PAYMENT_TYPE_OPTIONS },
      isCash: { inlineEditable: false },
      adapter: { inlineEditable: false },
      sortOrder: { inlineEditable: false },
      externalId: { inlineEditable: false },
    },
    list: {
      fields: onlyFields("PaymentMethod", {
        title: { title: "Payment method name" },
        type: {
          title: "Type",
          type: "select",
          isIn: PAYMENT_TYPE_OPTIONS,
          displayModifier: (value: string) => PAYMENT_TYPE_TITLES[value] ?? value,
        },
        isCash: { title: "Cash" },
        adapter: { title: "Adapter" },
        enable: { title: "Enabled" },
        sortOrder: { title: "Sorting order" },
        externalId: { title: "External ID" },
      }),
    },
    edit: {
      fields: onlyFields("PaymentMethod", {
        title: {
          title: "Payment method name",
          tooltip: "Payment method name shown to customers at checkout.",
        },
        type: {
          title: "Type",
          type: "select",
          isIn: PAYMENT_TYPE_OPTIONS,
          tooltip: "Payment processing type: internal, external gateway, on delivery, or test.",
        },
        enable: {
          title: "Enabled",
          tooltip: "Whether this payment method is available at checkout.",
        },
        isCash: {
          title: "Cash",
          tooltip: "Marks this payment method as cash payment.",
        },
        sortOrder: {
          title: "Sorting order",
          tooltip: "Display order of this payment method at checkout.",
        },
        description: {
          title: "Description",
          type: "text",
          tooltip: "Additional note about this payment method shown to customers.",
        },
        adapter: {
          title: "Adapter",
          disabled: true,
          tooltip: "Technical payment adapter identifier.",
        },
        externalId: {
          title: "External ID",
          disabled: true,
          tooltip: "Payment method identifier in the external ERP/RMS.",
        },
        customData: {
          title: "Custom data",
          type: "json",
          disabled: true,
          tooltip: "Additional metadata attached by modules or integrations.",
        },
      }),
    },
    add: {
      fields: onlyFields("PaymentMethod", {
        title: {
          title: "Payment method name",
          tooltip: "Payment method name shown to customers at checkout.",
        },
        type: {
          title: "Type",
          type: "select",
          isIn: PAYMENT_TYPE_OPTIONS,
          tooltip: "Payment processing type: internal, external gateway, on delivery, or test.",
        },
        adapter: {
          title: "Adapter",
          tooltip: "Technical payment adapter identifier (optional for on-delivery and test types).",
        },
        enable: {
          title: "Enabled",
          tooltip: "Whether this payment method is available at checkout.",
        },
        isCash: {
          title: "Cash",
          tooltip: "Marks this payment method as cash payment.",
        },
        sortOrder: {
          title: "Sorting order",
          tooltip: "Display order of this payment method at checkout.",
        },
        description: {
          title: "Description",
          type: "text",
          tooltip: "Additional note about this payment method shown to customers.",
        },
        externalId: {
          title: "External ID",
          tooltip: "Payment method identifier in the external ERP/RMS.",
        },
      }),
    },
  },
  mediafile: {
    model: 'mediafile',
    title: 'Media Files',
    icon: 'image',
    navbar: { visible: false },
    list: {
      fields: {
        id: true,
        type: true,
        original: true,
        createdAt: true
      }
    }
  },
  CustomerNotification: {
    model: "notification",
    title: "Notifications",
    icon: "notifications",
    navbar: { visible: false },
    list: NotificationConfig.list(),
    edit: NotificationConfig.edit(),
    remove: false,
  },
  // The `settings` model is deliberately NOT bound here. Settings are edited through
  // the dedicated Settings Manager page (hook/bindAdminpanel.ts → /settings-manager),
  // which is the only UI that honours the model's `secret` flag: the generic model CRUD
  // renders every column as-is and would print tokens/passwords in the list, and its
  // per-field displayModifier receives only the value, never the row, so a secret row
  // cannot be masked there.
};
