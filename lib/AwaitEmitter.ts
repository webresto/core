const sleep = require("util").promisify(setTimeout);
type func = (...args: any) => any | Promise<any>;
// todo: fix types model instance to {%ModelName%}Record for GroupRecord";
// todo: fix types model instance to {%ModelName%}Record for DishRecord";
// todo: fix types model instance to {%ModelName%}Record for PaymentDocument"
// todo: fix types model instance to {%ModelName%}Record for OrderRecord';
import Customer from "../interfaces/Customer";
import OrderAddress from "../interfaces/OrderAddress";
// todo: fix types model instance to {%ModelName%}Record for Settings"
// todo: fix types model instance to {%ModelName%}Record for User";
import { Payment } from "../interfaces/Payment";
// todo: fix types model instance to {%ModelName%}Record for OrderDish"
// todo: fix types model instance to {%ModelName%}Record for Maintenance"
import { DialogBox } from "./DialogBox";
// todo: fix types model instance to {%ModelName%}Record for Promotion";
import { InitCheckout } from "./order/OrderHelper";
import { GetGroupType, GroupRecord } from "../models/Group";
import { DishRecord } from "../models/Dish";
import type { RMSOutOfStockEventItem } from "../adapters";
import { CriteriaQuery } from "../interfaces/ORMModel";
import { OrderModifier } from "../interfaces/Modifier";

import { PaymentDocumentRecord } from "../models/PaymentDocument";
import { SettingsRecord } from "../models/Settings";
import { UserRecord } from "../models/User";
import { UserLocationRecord } from "../models/UserLocation";
import { OrderDishRecord } from "../models/OrderDish";
import { OrderRecord, PaymentBack, ServiceType } from "../models/Order";
import { MaintenanceRecord } from "../models/Maintenance";
import { PromotionRecord } from "../models/Promotion";
import { DishPlaceRecord } from "../models/DishPlace";
import { PlaceRecord } from "../models/Place";
import { CityRecord } from "../models/City";
import { DeliveryZoneRecord } from "../models/DeliveryZone";
import { PaymentMethodRecord } from "../models/PaymentMethod";
import { BonusProgramRecord } from "../models/BonusProgram";
import { SelectedMediaFileRecord } from "../models/SelectedMediaFile";
import { CatalogMetaRecord } from "../models/CatalogMeta";
import { DishMetaRecord } from "../models/DishMeta";

/**
 * Naming conventions can greatly enhance the readability and understanding of code, especially for those who may not be familiar with it. Using a structured approach like "module:action-before/after-read/write" can make it intuitive. Let's break down the example "core:add-dish-before-write":

    "core" refers to the module or core functionality involved.
    "add-dish" indicates the action being performed, which is adding a dish.
    "before-write" suggests when this action occurs, in this case, it's before a write operation.

  So, this name indicates that within the core module, there's a function or process for adding a dish, and it happens before a write operation.
 *  
 */
declare global {
  interface IAwaitEmitter {
    "rms-sync:before-each-group-item": [GroupRecord],
    "rms-sync:before-each-product-item": [DishRecord]
    "rms-sync:after-sync-products": []
    "rms-sync:out-of-stocks-before-each-product-item": [RMSOutOfStockEventItem]
    "rms-sync:after-sync-out-of-stocks": []
    "core:product-before-create": [DishRecord]
    "core:payment-document-check": [PaymentDocumentRecord]
    "core:payment-document-paid": [PaymentDocumentRecord]
    "core:payment-document-checked-document": [PaymentDocumentRecord]
    "core:payment-document-before-cancel": [PaymentDocumentRecord]
    "core:payment-document-canceled": [PaymentDocumentRecord]
    "core:payment-document-superseded": [PaymentDocumentRecord]
    "core:payment-document-confirmed-manually": [PaymentDocumentRecord]
    "core:order-after-order": [OrderRecord]
    "core:order-before-order": [OrderRecord]
    "core:order-order-service-type": [OrderRecord, ServiceType]
    "core:order-service-type": [OrderRecord, Customer, ServiceType, OrderAddress]
    "core:order-check": [OrderRecord, Customer, ServiceType, OrderAddress, string]
    "core:order-after-check-counting": [OrderRecord]
    "core:order-before-check": [OrderRecord, Customer, ServiceType, OrderAddress]
    "core:order-check-delivery": [OrderRecord]
    [key: `settings:${string}`]: [SettingsRecord];
    "core:user-after-create": [UserRecord]
    /** A customer has logged in (`AuthService.complete`): the account, its projections and its bonus programs are up to date. */
    "core:user-after-login": [UserRecord]
    /** An account is about to be deleted (`User.delete`): its identities are still there. */
    "core:user-before-delete": [UserRecord]
    /** A saved address of a customer was deleted. */
    "core:user-location-after-destroy": [UserLocationRecord]
    "core:payment-document-before-create": [Payment]
    "core:order-after-dopaid": [OrderRecord]
    "core:order-after-dopaid-error": [OrderRecord, unknown]
    "core:order-after-count": [OrderRecord]
    "core:count-after-delivery-cost": [OrderRecord]
    "core:order-after-check-delivery": [OrderRecord]
    "core:count-before-delivery-cost": [OrderRecord]
    "core:order-after-promotion": [OrderRecord]
    "core:order-after-done": [OrderRecord, UserRecord, {isNewUser: boolean}]
    "core:count-before-promotion": [OrderRecord]
    "core:orderproduct-change-amount": [OrderDishRecord]
    "core:order-return-full-order-destroy-orderdish": [DishRecord, OrderRecord]
    "core:order-before-count": [OrderRecord]
    /** The order moved to another kitchen, and these products did not come with it. */
    "core:order-cooking-place-changed": [OrderRecord, string[]]
    "core:order-log": [OrderRecord, import("../models/Order").OrderLogEntry]
    "core:order-payment": [OrderRecord, PaymentBack]
    "core:order-init-checkout": [OrderRecord, InitCheckout]
    "core:maintenance-enabled": [MaintenanceRecord]
    "core:maintenance-disabled": []
    "core:group-get-menu": [GroupRecord[], string]
    "core:group-get-groups": [GetGroupType, { [groupId: string]: string }]
    "core:group-after-create": [GroupRecord]
    "core:group-before-update": [GroupRecord]
    "core:group-after-update": [GroupRecord]
    "core:group-before-create": [GroupRecord]
    /** A group was deleted for good (not `isDeleted`). */
    "core:group-after-destroy": [GroupRecord]
    'core:product-after-create': [DishRecord]
    'core:product-after-update': [DishRecord]
    'core:product-before-update': [DishRecord]
    /** A product was deleted for good (not `isDeleted`). */
    'core:product-after-destroy': [DishRecord]
    "core:product-get-dishes": [DishRecord[]]
    /** A photo was linked to a product or a group, or unlinked. */
    "core:selected-media-file-changed": [SelectedMediaFileRecord]
    /** A catalog metadata node or dish-metadata link was created, changed or deleted. */
    "core:catalog-meta-changed": [CatalogMetaRecord | DishMetaRecord]
    /** The stock or the stop of a product at a point changed: an operator, the RMS, an order took from it; a deleted row - no limit any more. */
    "core:dish-place-changed": [DishPlaceRecord]
    /** A promotion was created, changed or deleted, or its hours opened or closed it (`lib/hours-sweep`): the prices of the menu may change. */
    "core:promotion-changed": [PromotionRecord]
    /** A point was created, changed or deleted, or its hours opened or closed it (`lib/hours-sweep`): switched off, its hours, its address. */
    "core:place-changed": [PlaceRecord]
    /** A city was created, changed or deleted. */
    "core:city-changed": [CityRecord]
    /** A delivery zone was created, changed or deleted, or its hours opened or closed it (`lib/hours-sweep`): the terms of an address may change. */
    "core:delivery-zone-changed": [DeliveryZoneRecord]
    /** A way to pay was created, changed or deleted. */
    "core:payment-method-changed": [PaymentMethodRecord]
    /** A bonus program was created, changed or deleted. */
    "core:bonus-program-changed": [BonusProgramRecord]
    /** Any setting was created or changed (`settings:<key>` - one of them). */
    "core:settings-changed": [SettingsRecord]
    "dialog-box:new": [DialogBox]
    "dialog-box:answer-received": [string, string]
    /**
     * A message to a device: the storefront gets it by the subscription `message` (graphql) and shows it as a toast.
     * `code` and `data` - for a storefront that knows the code (countCart: the products it took out of the basket).
     */
    "send-message": [{ deviceId: string; type: string; title: string; message?: string; code?: number; data?: unknown }]
    "core:order-dish-changed": [OrderDishRecord],
    "core:add-product-before-write": [OrderRecord, DishRecord]
    "promotion-process:debug": [number, OrderRecord, PromotionRecord, any],
    "core:adapter-rms-sync-out-of-stock-touch": []
    "core:order-after-create": [OrderRecord],
    "core:order-after-update": [OrderRecord],
    "core:order-before-add-dish": [CriteriaQuery<OrderRecord>, DishRecord | string, number, OrderModifier[], string, "user" | "promotion" | "core" | "custom", boolean | undefined, number | undefined],
    "core:order-add-dish-reject-amount": [CriteriaQuery<OrderRecord>, DishRecord | string, number, OrderModifier[], string, "user" | "promotion" | "core" | "custom", boolean | undefined, number | undefined],
    /** A place-based menu mode could not name a cooking point, so nothing may be added yet. */
    "core:order-add-dish-reject-no-place": [CriteriaQuery<OrderRecord>, DishRecord | string, number, OrderModifier[], string, "user" | "promotion" | "core" | "custom", boolean | undefined, number | undefined],
    "core:order-after-add-dish": [OrderDishRecord, CriteriaQuery<OrderRecord>, DishRecord | string, number, OrderModifier[], string, "user" | "promotion" | "core" | "custom", boolean | undefined, number | undefined],
    "core:order-before-remove-dish": [CriteriaQuery<OrderRecord>, OrderDishRecord, number, boolean | undefined],
    "core:order-remove-dish-reject-no-orderdish": [CriteriaQuery<OrderRecord>, OrderDishRecord, number, boolean | undefined],
    "core:order-before-set-count": [CriteriaQuery<OrderRecord>, OrderDishRecord, number],
    "core:order-set-count-reject-amount": [CriteriaQuery<OrderRecord>, OrderDishRecord, number],
    "core:order-after-set-count": [OrderRecord, CriteriaQuery<OrderRecord>, OrderDishRecord, number],
    "core:order-set-count-reject-no-orderdish": [CriteriaQuery<OrderRecord>, OrderDishRecord, number],
    "core:order-before-set-comment": [CriteriaQuery<OrderRecord>, OrderDishRecord, string],
    "core:order-after-set-comment": [CriteriaQuery<OrderRecord>, OrderDishRecord, string],
    "core:order-set-comment-reject-no-orderdish": [CriteriaQuery<OrderRecord>, OrderDishRecord, string],
    "core:order-was-cleared": [CriteriaQuery<OrderRecord>],
    "core:order-set-tag": [CriteriaQuery<OrderRecord>, string],
    "core:order-set-custom-data": [CriteriaQuery<OrderRecord>, object],
    "core:order-after-remove-dish": [OrderRecord, string, DishRecord, number, boolean]
    /**
     * A delivery the auth ledger paid for (design2 И6). The payload carries the method and
     * nothing about who it was aimed at: this feeds a metrics registry whose cardinality rules
     * forbid ids, numbers and device ids as labels (send-caps.md §2).
     */
    "core:auth-send": [{ adapter: string; offer: string }]
    /** An auth delivery that was refused before any money was spent, by which cap (send-caps.md §2). */
    "core:auth-send-refused": [{ reason: import("./AuthService").AuthSendRefusal }]
    "core:notification-created": [import("../models/Notification").NotificationRecord]
    "core:notification-log": [import("../models/Notification").NotificationRecord, import("./notifications/NotificationLogHelper").NotificationLogEntry]
    "core:notification-delivery-attempt": [import("../models/Notification").NotificationRecord, { channel: string; result: "success" | "failed" }]
    /** Collected by the admin panel link registry. Subscribers return admin page links. */
    "admin-panel:collect-links": []
  }
}

/**
 * A class that allows you to create events and wait for the execution of their subscriptions, whether it is a synchronous function or a function that returns
 * Promise.At the moment of execution of the event, it starts all execution subscriptions, remembering the result of each (successful,
 * with an error or timed out).
 */
export default class AwaitEmitter {
  readonly events: Event[];
  readonly timeout: number;
  readonly declarations: { name: string, description: string }[]

  /**
   * @param timeout - specifies how many milliseconds to wait for functions that return a Promise.
   */
  constructor(timeout?: number) {
    this.timeout = timeout || 1000;
    this.events = [];
    this.declarations = [];
  }

  /**
 * Declare event
 * Declarations are needed so that we can get a list of system events
 * @param name - event name
 * @param id - subscriber ID to remove
 */
  declare<N extends keyof IAwaitEmitter>(name: N, description: string = "unknown event"): void {
    const index = this.declarations.findIndex((_declaration) => _declaration.name === name);
    if (index !== -1) {
      this.declarations.splice(index, 1);
    }
    this.declarations.push({ name, description })
  }

  /**
   * Issues one declaration per event
   * @param name event name
   * @returns 
   */
  getDeclaration<N extends keyof IAwaitEmitter>(name: N) {
    return this.declarations.find((_declaration) => _declaration.name === name);
  }

  /**
   *Issuer of all declarations
   * @returns 
   */
  getDeclarations() {
    return this.declarations
  }

  /**
   * Remove event subscription
   * @param name - event name
   * @param id - subscriber ID to remove
   */
  off<N extends keyof IAwaitEmitter>(name: N, id: string): AwaitEmitter {
    // stored by the name `on` makes of it
    const _name = name.toLowerCase().replace(/[^a-z]/ig, '-');
    const event = this.events.find((e) => e.name === _name);
    if (event) {
      const index = event.subscribers.findIndex((subscriber) => subscriber.id === id);
      if (index !== -1) {
        event.subscribers.splice(index, 1); // Remove the subscriber
      }
    }
    return this;
  }

  /**
   * Event subscription
   * @param name - event name
   * @param id - subscriber id
   * @param handler - handler function
   */
  on<N extends keyof IAwaitEmitter>(name: N, id: string, handler: (...args: [...IAwaitEmitter[N], number]) => void): AwaitEmitter {
    const _name = name.toLowerCase().replace(/[^a-z]/ig, '-');
    let event = this.events.find((e) => e.name === _name);
    if (!event) {
      event = new Event(_name);
      this.events.push(event);
    }

    const index = event.subscribers.findIndex((subscriber) => subscriber.id === id);
    if (index !== -1) {
      event.subscribers[index] = { handler: handler, id: id };
    } else {
      event.subscribers.push({ handler: handler, id: id });
    }

    return this;
  }

  /**
   * Emits an event with name and args.If the subscriber function does not return a Promise, then it is considered synchronous
   * and is executed immediately, if the listener function returns a Promise, then it, along with the rest of the same listeners
   * runs in parallel and may time out.If the listener is then executed after
   * timeout, an appropriate message will be displayed
   * @param name - event name
   * @param args - arguments
   * @return Array of HandlerResponse objects
   */

  async emit<N extends keyof IAwaitEmitter>(name: N, ...args: [...IAwaitEmitter[N], number?]): Promise<HandlerResponse[]> {
    
    if(!this.getDeclaration(name) && name.split(':')[0] !== "settings") {
      sails.log.warn(`There are no declarations for event [${name}].\nPlease add a declaration using the (emitter.declare) method`)
      this.declare(name)
    }
    
    const _name = name.toLowerCase().replace(/[^a-z]/ig, '-');
    const that = this;
    const event = this.events.find((l) => l.name === _name);
    if (!event) return [];
    let timeout;
    if (typeof args[args.length - 1] === "number") {
      timeout = args[args.length - 1];
    } else {
      timeout = that.timeout;
      args.push(timeout)
    }

    const res: HandlerResponse[] = [];
    const executor = event.subscribers.map(
      (subscriber) =>
        async function () {
          try {
            if (sails.config.log && sails.config.log.level === "silly" && process.env.AWAIT_EMITTER_SILLY) {
              let debugRay = "ROUND: " + Math.floor(Math.random() * 1000000000) + 1 + " < " + new Date();
              //@ts-ignore
              args = args.map((arg) => {
                if (typeof arg === "object") {
                  return new Proxy(arg, {
                    set: function (target, key, value) {
                      let id = formatTrace(name, subscriber, debugRay, key, value, target);
                      console.trace(id)
                      target[key] = value;
                      return true;
                    },
                  });
                } else {
                  return arg;
                }
              });
            } //silly

            const handlerResult = subscriber.handler.apply(that, args);

            // If this is a promise, then we are waiting
            if (!!handlerResult && (typeof handlerResult === "object" || typeof handlerResult === "function") && typeof handlerResult.then === "function") {
              // from isPromise
              let timeoutEnd = false;
              let successEnd = false;

              // stop timer
              const execTimeout = async function () {
                await sleep(timeout);
                if (!successEnd) {
                  timeoutEnd = true;
                  res.push(new HandlerResponse(subscriber.id, null, null, true));
                }
              };
              /**
               * 
               * TODO:
               * Add TTL for emmiter
               * 
               * To know how many functions were performed before it
               */
              const execHandler = async function () {
                const now = new Date();
                try {
                  const result = await handlerResult;
                  if (!timeoutEnd) {
                    successEnd = true;
                    res.push(new HandlerResponse(subscriber.id, result));
                  } else {
                    const listenerName = subscriber.id;
                    sails.log.silly(`[${listenerName}] event of action [${name}] end after [${new Date().getTime() - now.getTime()}] ms`);
                  }
                } catch (e) {
                  successEnd = true;
                  res.push(new HandlerResponse(subscriber.id, null, e));
                }
              };

              await Promise.race([execTimeout(), execHandler()]);

              // If the function is not a promise, then execute it immediately
            } else {
              try {
                res.push(new HandlerResponse(subscriber.id, handlerResult));
              } catch (e) {
                res.push(new HandlerResponse(subscriber.id, null, e));
              }
            }
          } catch (e) {
            res.push(new HandlerResponse(subscriber.id, null, e));
          }
        }
    );

    await Promise.all(executor.map((subscriber) => subscriber()));

    return res;
  }
}

/**
 * Event object, stores the name of the event and its listeners
 */
class Event {
  name: string;
  subscribers: {
    handler: func;
    id: string;
  }[];

  constructor(name: string) {
    this.name = name;
    this.subscribers = [];
  }
}

/**
 * HandlerResponse object, contains a mark where the listener came from, the state of the result (success, error, timeout), and the result or
 * error returned or called by the function
 */
class HandlerResponse {
  id: string;
  state: "success" | "error" | "timeout";
  result: any;
  error: any;

  constructor(id: string, result: any, error?: any, timeout?: boolean) {
    this.id = id;
    this.result = result;
    this.error = error;
    this.state = timeout ? "timeout" : this.error ? "error" : "success";
    if (error) {
      sails.log.error(`Emitter with id [${id ?? 'some'}], was finished with error:`, error)
    }
  }
}


function formatTrace(name: string, subscriber: { handler: any; id: any; }, debugRay: string, key: string | symbol, value: any, target: any) {
  return `
-----------------------------------------------------------------
Event: \x1b[40m\x1b[33m\x1b[5m ${name} <- ${subscriber.id}  \x1b[0m : ${debugRay}
\x1b[33m${key as string} : ${JSON.stringify(value, null, 2)} \x1b[0m
  
method listing:

${subscriber.handler}

\x1b[32m ↷↷↷↷↷↷↷↷↷↷↷
${JSON.stringify(target, null, 2)}


TRACE: 
                    `
}
