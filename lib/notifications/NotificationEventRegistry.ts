/**
 * NotificationEventRegistry
 *
 * In-memory catalog of notification *events* (business triggers), e.g.
 * `order_accepted`, `order_on_the_way`, `user_birthday`, `user_otp_requested`.
 *
 * Important (see ai-notes/notifications-design-notes.md §2):
 *  - registering an event is NOT the same as enabling sending. A registered event
 *    on its own does not create notifications and does not start delivery.
 *  - sending is configured separately at the notification *type* level
 *    (NotificationTypeRegistry, backed by the NotificationRules model).
 *
 * Any module can register a new event through `registerEvent(...)`. The registry is
 * stored on a globalThis singleton so it survives hot-reload like
 * NotificationManager.channels.
 */

import { ContextField, ContextSchema, normalizeContextSchema } from "./notificationContextSchema";

/**
 * Context shapes shared by the core order/user events. These describe the branches
 * core passes to NotificationService.emit; they drive editor autocomplete and
 * unknown-`{{path}}` validation, so keep them in sync with the emit call sites.
 */
const CORE_USER_SCHEMA: ContextField = {
  type: "object",
  description: "The recipient user.",
  fields: {
    firstName: { type: "string", description: "User's first name.", example: "Alex" },
    lastName: { type: "string", description: "User's last name.", example: "Ivanov" },
    phone: { type: "string", description: "Phone number.", example: "+79991234567" },
    email: { type: "string", description: "Email address.", example: "alex@example.com" },
    birthday: { type: "date", description: "Date of birth." },
    locale: { type: "string", description: "Preferred locale.", example: "ru" },
  },
};

const CORE_ORDER_SCHEMA: ContextField = {
  type: "object",
  description: "The order this notification is about.",
  fields: {
    number: { type: "string", description: "Order number from the RMS/POS (falls back to shortId).", example: "152" },
    shortId: { type: "string", description: "Internal short order id (last 8 chars).", example: "A-1234" },
    state: { type: "string", description: "Current order state.", example: "ORDER" },
    total: { type: "number", description: "Grand total (currency units).", example: 540 },
    basketTotal: { type: "number", description: "Items subtotal before delivery.", example: 500 },
    deliveryCost: { type: "number", description: "Delivery cost.", example: 40 },
    dishesCount: { type: "number", description: "Number of dishes.", example: 3 },
    comment: { type: "string", description: "Customer comment.", example: "Leave at the door" },
    paymentMethod: { type: "string", description: "Payment method.", example: "card" },
    date: { type: "date", description: "Requested delivery/pickup time." },
    customer: {
      type: "object",
      description: "Customer contact details.",
      fields: {
        name: { type: "string", description: "Customer name.", example: "Alex" },
        phone: { type: "string", description: "Customer phone.", example: "+79991234567" },
      },
    },
    address: {
      type: "object",
      description: "Delivery address.",
      fields: {
        formatted: { type: "string", description: "The whole address line.", example: "Lenina, 10" },
        home: { type: "string", description: "House/building.", example: "10" },
        city: { type: "string", description: "City.", example: "City name" },
      },
    },
    dishes: {
      type: "array",
      description: "Ordered dishes.",
      items: {
        type: "object",
        fields: {
          name: { type: "string", description: "Dish name.", example: "Margherita" },
          amount: { type: "number", description: "Quantity.", example: 2 },
        },
      },
    },
  },
};

// Top-level recipient contact derived from Order.customer. Present even for guest
// orders (no bound account) and takes priority over the linked account, so order
// templates can render the real recipient via {{customer.name}} / {{customer.phone}}.
const CORE_CUSTOMER_SCHEMA: ContextField = {
  type: "object",
  description: "Order contact (Order.customer) — the real recipient, present even for guest orders.",
  fields: {
    name: { type: "string", description: "Customer name.", example: "Alex" },
    phone: { type: "string", description: "Customer phone.", example: "+79991234567" },
  },
};

export interface NotificationEventDefinition {
  /** Unique event key, snake_case, e.g. "order_on_the_way" */
  key: string;
  /** Human-readable name */
  name: string;
  /** What triggers this event and when */
  description?: string;
  /** Module that registered the event (for diagnostics) */
  sourceModule?: string;
  /**
   * Which context branches are expected to be passed when emitting this event,
   * e.g. ["order", "user"]. Used for documentation / dry-run hints only.
   * Derived from `contextSchema` keys when omitted.
   */
  contextKeys?: string[];
  /**
   * Typed shape of the context branches (fields, types, descriptions). Drives the
   * template editor's autocomplete and the unknown-`{{path}}` validation. Optional:
   * an event without a schema is simply not path-validated (today's behaviour).
   */
  contextSchema?: ContextSchema;
  /**
   * The switch of the customer's profile that turns this event off for them (`User.notificationSettings`). None - the
   * customer cannot turn it off: a login code, the security of the account.
   */
  setting?: NotificationSetting;
}

/**
 * The switches of the customer's profile: the notifications of promotions and offers, and of bonuses. The state of an
 * order has none: it is the order the customer made, and it always reaches them - the restaurant system keeps those
 * notifications mandatory too (its `transactional` ones, 2026-12-09).
 */
export const NOTIFICATION_SETTINGS = ["promo", "bonus"] as const;
export type NotificationSetting = (typeof NOTIFICATION_SETTINGS)[number];

/** Whether the customer lets an event reach them: an event without a setting always does; a setting not named is on */
export function allowedByUser(eventKey: string, user: { notificationSettings?: Record<string, boolean> | null } | null | undefined): boolean {
  const setting = NotificationEventRegistry.getEvent(eventKey)?.setting;
  return !setting || user?.notificationSettings?.[setting] !== false;
}

const NOTIFICATION_EVENTS_GLOBAL_KEY = "__restoappNotificationEvents";

function getSharedEventsRegistry(): Map<string, NotificationEventDefinition> {
  const globalScope = globalThis as any;
  if (!(globalScope[NOTIFICATION_EVENTS_GLOBAL_KEY] instanceof Map)) {
    globalScope[NOTIFICATION_EVENTS_GLOBAL_KEY] = new Map<string, NotificationEventDefinition>();
  }
  return globalScope[NOTIFICATION_EVENTS_GLOBAL_KEY] as Map<string, NotificationEventDefinition>;
}

function normalizeKey(key: unknown): string {
  return String(key || "").trim();
}

export class NotificationEventRegistry {
  private static get registry(): Map<string, NotificationEventDefinition> {
    return getSharedEventsRegistry();
  }

  /**
   * Register (or update) a notification event. Idempotent: re-registering an
   * existing key merges/overwrites its metadata.
   */
  static registerEvent(definition: NotificationEventDefinition): NotificationEventDefinition | null {
    const key = normalizeKey(definition?.key);
    if (!key) {
      try {
        sails.log.warn("[NotificationEventRegistry] registerEvent called without a key");
      } catch (_e) { /* sails may be unavailable during early import */ }
      return null;
    }

    const contextSchema = normalizeContextSchema(definition.contextSchema);
    const explicitKeys = Array.isArray(definition.contextKeys)
      ? definition.contextKeys.map((item) => String(item)).filter(Boolean)
      : undefined;
    // Fall back to the schema's branch names so callers can supply just a schema.
    const contextKeys = explicitKeys && explicitKeys.length > 0
      ? explicitKeys
      : (contextSchema ? Object.keys(contextSchema) : undefined);

    const entry: NotificationEventDefinition = {
      key,
      name: String(definition.name || key),
      description: definition.description ? String(definition.description) : undefined,
      sourceModule: definition.sourceModule ? String(definition.sourceModule) : undefined,
      contextKeys,
      contextSchema,
      setting: definition.setting && NOTIFICATION_SETTINGS.includes(definition.setting) ? definition.setting : undefined,
    };

    NotificationEventRegistry.registry.set(key, entry);
    return entry;
  }

  static isRegistered(key: string): boolean {
    return NotificationEventRegistry.registry.has(normalizeKey(key));
  }

  static getEvent(key: string): NotificationEventDefinition | null {
    return NotificationEventRegistry.registry.get(normalizeKey(key)) || null;
  }

  static listEvents(): NotificationEventDefinition[] {
    return Array.from(NotificationEventRegistry.registry.values())
      .sort((a, b) => a.key.localeCompare(b.key));
  }

  static unregisterEvent(key: string): boolean {
    return NotificationEventRegistry.registry.delete(normalizeKey(key));
  }

  /**
   * Register the events that ship with core. Called from afterHook.ts on boot.
   * Defaults per design notes §2: registered but not enabled for sending.
   */
  static registerCoreDefaults(): void {
    // Three keys rather than one with a `kind` field: an operator writes different text and
    // picks different channels for "a new way into your account" and "your number was changed",
    // and a template that branches internally is programming inside an admin textarea
    // (extend_user_account §6.3). Every one of them is emitted from AuthService and nowhere else.
    const IDENTITY_SCHEMA = {
      type: "object" as const,
      description: "The sign-in method that was added or removed.",
      fields: {
        provider: { type: "string" as const, description: "phone | telegram | max | vk", example: "telegram" },
        title: { type: "string" as const, description: "Human-readable provider name.", example: "Telegram" },
        maskedTarget: { type: "string" as const, description: "Masked identifier — never the full number.", example: "+7 ••• 42-88" },
      },
    };

    NotificationEventRegistry.registerEvent({
      key: "order_accepted",
      name: "Order accepted",
      description: "Fires when an order is accepted/created for processing.",
      sourceModule: "core",
      contextSchema: { order: CORE_ORDER_SCHEMA, user: CORE_USER_SCHEMA, customer: CORE_CUSTOMER_SCHEMA },
    });
    NotificationEventRegistry.registerEvent({
      key: "order_on_the_way",
      name: "Order on the way",
      description: "Fires when an order is dispatched and on the way to the customer.",
      sourceModule: "core",
      contextSchema: { order: CORE_ORDER_SCHEMA, user: CORE_USER_SCHEMA, customer: CORE_CUSTOMER_SCHEMA },
    });
    NotificationEventRegistry.registerEvent({
      key: "user_birthday",
      name: "User birthday",
      description: "Fires on the user's birthday.",
      sourceModule: "core",
      setting: "promo",
      contextSchema: { user: CORE_USER_SCHEMA },
    });
    NotificationEventRegistry.registerEvent({
      key: "user_otp_requested",
      name: "User OTP requested",
      description: "Fires when a one-time password is requested by the user.",
      sourceModule: "core",
      contextSchema: {
        user: CORE_USER_SCHEMA,
        otp: {
          type: "object",
          description: "One-time password payload.",
          fields: {
            code: { type: "string", description: "The OTP code to show the user.", example: "482915" },
            ttlSec: { type: "number", description: "Seconds until the code expires.", example: 300 },
          },
        },
      },
    });
    NotificationEventRegistry.registerEvent({
      key: "user_identity_linked",
      name: "Sign-in method added",
      description:
        "Fires when a way into the account is added. Goes to the CURRENT owner — the number on " +
        "record before the change — never to the channel being added (extend_user_account §6.2, И11).",
      sourceModule: "core",
      contextSchema: {
        user: CORE_USER_SCHEMA,
        identity: IDENTITY_SCHEMA,
        isFirst: { type: "boolean", description: "First account of this provider on the profile.", example: false },
      },
    });
    NotificationEventRegistry.registerEvent({
      key: "user_identity_unlinked",
      name: "Sign-in method removed",
      description: "Fires when a way into the account is removed, by the user or by an operator.",
      sourceModule: "core",
      contextSchema: { user: CORE_USER_SCHEMA, identity: IDENTITY_SCHEMA },
    });
    NotificationEventRegistry.registerEvent({
      key: "user_primary_phone_changed",
      name: "Primary phone changed",
      description:
        "Fires when the primary number changes. Emitted BEFORE the switch and addressed to the " +
        "OLD number: sent afterwards it would reach whoever just initiated the change.",
      sourceModule: "core",
      contextSchema: {
        user: CORE_USER_SCHEMA,
        from: IDENTITY_SCHEMA,
        to: IDENTITY_SCHEMA,
      },
    });
  }
}
