import ORM from "../interfaces/ORM";
import {ORMModel} from "../interfaces/ORMModel";
import { v4 as uuid } from "uuid";
import OrderAddress from "../interfaces/OrderAddress";
import { wholeLine } from "../lib/user-location";
import { UserRecord } from "./User";

/**
 * An address of the customer — of a placed delivery or added by them:
 * `Order.address` without the catalog node.
 *
 * No node on purpose. A saved address is where the courier went, and a catalog
 * edit — a street renamed, a house moved or deleted — must not move it. The line
 * and the coordinate are everything an order needs from it.
 */
type LocationAddress = Omit<OrderAddress, "node"> & { formatted: string };

/** The flat of an address: what the next order to the same flat takes from the last one (`remember`). */
const FLAT = ["apartment", "floor", "entrance", "doorphone"] as const;

/** One attribute per field of `OrderAddress`, so the two shapes cannot drift apart. */
const addressAttributes: Record<keyof LocationAddress, object> = {
  formatted: {
    type: "string",
    required: true,
  },
  city: {
    type: "string",
    allowNull: true,
  },
  home: {
    type: "string",
    allowNull: true,
  },
  housing: {
    type: "string",
    allowNull: true,
  },
  apartment: {
    type: "string",
    allowNull: true,
  },
  entrance: {
    type: "string",
    allowNull: true,
  },
  floor: {
    type: "string",
    allowNull: true,
  },
  doorphone: {
    type: "string",
    allowNull: true,
  },
  comment: {
    type: "string",
    allowNull: true,
  },
  coordinate: {
    type: "json",
  },
};

let attributes = {

  /** ID */
  id: {
    type: "string",
    //required: true,
  } as unknown as string,

  /** What the storefront lists. `formatted` unless given. */
  name: {
    type: "string",
    allowNull: true,
  } as unknown as string,

  ...(addressAttributes as unknown as LocationAddress),

  /**
   * Set as default for specific user
   * */
  isDefault: {
    type: 'boolean',
  } as unknown as boolean,

  user: {
    model: 'user',
    required: true
  } as unknown as UserRecord | string,

  customData: "json" as unknown as {
    [key: string]: string | boolean | number;
  } | string,
};

type attributes = typeof attributes;
export interface UserLocationRecord extends attributes, ORM {}

let Model = {

  async beforeCreate(init: UserLocationRecord, cb:  (err?: string) => void) {
    if (!init.id) {
      init.id = uuid();
    }

    if (!init.name) {
      init.name = init.formatted;
    }

    if(init.isDefault === true) {
      await UserLocation.update({user: init.user}, {isDefault: false})
    }

    cb();
  },

  afterDestroy(record: UserLocationRecord, cb: (err?: string) => void) {
    emitter.emit("core:user-location-after-destroy", record);
    cb();
  },

  /**
   * Makes one of the user's locations the default and unsets the rest of theirs.
   *
   * Scoped by the owner in both writes: an id of someone else's location finds
   * nothing and changes nothing, and is refused like an id that does not exist.
   */
  async setDefault(user: string, id: string): Promise<UserLocationRecord> {
    const [location] = await UserLocation.update!({ id, user }, { isDefault: true }).fetch();
    if (!location) throw `User location not found`;
    await UserLocation.update!({ user, id: { "!=": id } }, { isDefault: false });
    return location;
  },

  /**
   * Keeps an address of the customer, once per line and flat: the address of a
   * placed delivery, or one they add in their profile (`locationCreate`). A flat
   * is an address of its own — two flats of one house are two saved addresses,
   * as a restaurant system keeps them. The flat the user already has keeps its
   * name and whether it is the default, and takes the floor, the entrance and the
   * doorphone of the address given: the next order to it opens with those of the
   * last one. A flat new to a line the user has without a flat (picked on the
   * map, added in the profile) fills that one rather than making a second. An
   * address without a flat (a private house) to a line the user has leaves the
   * saved ones. True when the address is new to them.
   */
  async remember(user: string, address: OrderAddress): Promise<boolean> {
    if (!address.formatted) return false;
    const formatted = wholeLine(address.formatted, address.home);
    const given = address as Record<string, unknown>;
    const flatOf = (record: Record<string, unknown>) => String(record.apartment ?? "").trim();
    const apartment = flatOf(given);
    const saved = (await UserLocation.find!({ user, formatted })) as unknown as Record<string, unknown>[];
    const known = apartment ? (saved.find((row) => flatOf(row) === apartment) ?? saved.find((row) => !flatOf(row))) : saved[0];
    if (known) {
      const flat = Object.fromEntries(FLAT.map((key) => [key, given[key] ?? null]));
      if (apartment && FLAT.some((key) => (known[key] ?? null) !== flat[key])) {
        await UserLocation.update!({ id: known.id as string }, flat);
      }
      return false;
    }

    const tail = Object.keys(addressAttributes)
      .filter((key) => given[key] !== undefined && given[key] !== null)
      .map((key) => [key, given[key]]);
    await UserLocation.create!({ ...Object.fromEntries(tail), formatted, user }).fetch();
    return true;
  },
};

module.exports = {
  primaryKey: "id",
  attributes: attributes,
  ...Model,
};

declare global {
  const UserLocation: typeof Model & ORMModel<UserLocationRecord, never>;
}
