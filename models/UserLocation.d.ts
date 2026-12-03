import ORM from "../interfaces/ORM";
import { ORMModel } from "../interfaces/ORMModel";
import OrderAddress from "../interfaces/OrderAddress";
import { UserRecord } from "./User";
declare let attributes: {
    formatted: string;
    city?: string;
    home?: string;
    housing?: string;
    apartment?: string;
    entrance?: string;
    floor?: string;
    doorphone?: string;
    comment?: string;
    coordinate?: import("../interfaces/Geo").AddressPoint | null;
    /** ID */
    id: string;
    /** What the storefront lists. `formatted` unless given. */
    name: string;
    /**
     * Set as default for specific user
     * */
    isDefault: boolean;
    user: UserRecord | string;
    customData: {
        [key: string]: string | boolean | number;
    } | string;
};
type attributes = typeof attributes;
export interface UserLocationRecord extends attributes, ORM {
}
declare let Model: {
    beforeCreate(init: UserLocationRecord, cb: (err?: string) => void): Promise<void>;
    afterDestroy(record: UserLocationRecord, cb: (err?: string) => void): void;
    /**
     * Makes one of the user's locations the default and unsets the rest of theirs.
     *
     * Scoped by the owner in both writes: an id of someone else's location finds
     * nothing and changes nothing, and is refused like an id that does not exist.
     */
    setDefault(user: string, id: string): Promise<UserLocationRecord>;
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
    remember(user: string, address: OrderAddress): Promise<boolean>;
};
declare global {
    const UserLocation: typeof Model & ORMModel<UserLocationRecord, never>;
}
export {};
