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
      history: hiddenField,
      locations: hiddenField,
      devices: hiddenField,
      favorites: hiddenField,
      bonusProgram: hiddenField,
      identities: hiddenField,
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
      fields: {
        id: hiddenField,
        firstName: true,
        lastName: true,
        sex: true,
        email: true,
        phone: true,
        birthday: true,
        verified: { title: 'Phone verified', disabled: true },
        primaryPhone: hiddenField,
        allRequiredCustomFieldsAreFilled: true,
        temporaryCode: hiddenField,
        orderCount: true,
        isDeleted: true,
        customFields: true,
        customData: true,
        createdAt: hiddenField,
        updatedAt: hiddenField,
        history: hiddenField,
        locations: hiddenField,
        devices: hiddenField,
        favorites: hiddenField,
        bonusProgram: hiddenField,
        identities: hiddenField,
      }
    },
    add: {
      fields: {
        id: hiddenField,
        firstName: true,
        lastName: true,
        sex: true,
        email: true,
        phone: true,
        birthday: true,
        verified: { title: 'Phone verified', disabled: true },
        primaryPhone: hiddenField,
        allRequiredCustomFieldsAreFilled: true,
        temporaryCode: hiddenField,
        orderCount: hiddenField,
        isDeleted: true,
        customFields: true,
        customData: true,
        createdAt: hiddenField,
        updatedAt: hiddenField,
        history: hiddenField,
        locations: hiddenField,
        devices: hiddenField,
        favorites: hiddenField,
        bonusProgram: hiddenField,
        identities: hiddenField,
      }
    }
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
  },
  userbonustransaction: {
    model: 'userbonustransaction',
    title: 'Userbonus transactions',
    icon: 'swap_horiz',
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
    navbar: { visible: false },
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
      fields: {
        worktime: worktimeEditField,
      }
    },
    add: {
      fields: {
        worktime: worktimeEditField,
      }
    },
  },
  address: {
    model: 'address',
    title: 'Addresses',
    icon: 'location_on',
    filters: onlyFilterFields("Address", ["name", "type", "externalId"]),
    fields: {
      type: { inlineEditable: false },
      externalId: { inlineEditable: false },
      // A house a geocoder found, kept so it is not paid for twice: the operator
      // tells it from ours here and deletes a wrong one like any row.
      cache: { title: 'Found by a geocoder' },
    },
    list: {
      fields: onlyFields("Address", {
        name: { title: "Address name" },
        type: { title: "Address type" },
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
  },
  paymentMethod: {
    model: 'paymentmethod',
    title: 'Payment method',
    icon: 'payment',
    fields: {
      type: { inlineEditable: false },
      isCash: { inlineEditable: false },
      adapter: { inlineEditable: false },
      sortOrder: { inlineEditable: false },
      externalId: { inlineEditable: false },
    },
    list: {
      fields: onlyFields("PaymentMethod", {
        title: { title: "Payment method name" },
        type: { title: "Type" },
        isCash: { title: "Cash" },
        adapter: { title: "Adapter" },
        enable: { title: "Enabled" },
        sortOrder: { title: "Sorting order" },
        externalId: { title: "External ID" },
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
