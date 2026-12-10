// todo: fix types model instance to {%ModelName%}Record for Order"

import Address from "../../interfaces/Address"
import { OrderRecord } from "../../models/Order"


/**
 * **Soft delivery calculation**
 * This is done so that some deliveries can agree on the cost of delivery themselves.
 * If it is `allowed = true` and the `cost = null`, 
 * then this is only possible if the required delivery calculation flag is absent
 */
export interface Delivery {
  deliveryTimeMinutes: number
  allowed: boolean
  cost: number | null
  item: string | undefined
  message: string,
  /**
   * A flag that shows that it was not possible to recognize how to make a delivery 
   * street and house number not found.
   */
  deliveryLocationUnrecognized?: boolean
  /**
   * This flag indicates that there was an error not related to business logic. Any error like new Error
   */
  hasError?: boolean
  /**
   * Basket sum (order.basketTotal) from which delivery to this address is free
   * (before the address is set: see getFreeDeliveryFrom).
   * null/undefined: the adapter has no free-delivery threshold. Shown in the cart as
   * "N left until free delivery".
   */
  freeDeliveryFrom?: number | null
  /**
   * Calculated before the address is known (see calculateWithoutAddress).
   * The checkout still asks for the address, and the price is calculated again with it.
   */
  preliminary?: boolean
}

export default abstract class DeliveryAdapter {
  
  /**
   * Calc delivery
   * @returns Delivery
   */
  public abstract calculate(order: OrderRecord): Promise<Delivery>;

  /**
   * Reset order
   * @returns void
   */
  public async reset(order: OrderRecord): Promise<void> {
    order.delivery = {
      deliveryTimeMinutes: 0,
      allowed: false,
      cost: null,
      item: undefined,
      message: 'Shipping cost will be calculated'
    }
    order.deliveryCost = 0;
    order.deliveryItem = null;
    order.deliveryDescription = '';
  }

  public abstract checkAbility(address: Address): Promise<Delivery>;

  /**
   * Free-delivery threshold known before the address is: core asks for it while the
   * delivery cannot be calculated yet, so the cart can already show "N left until free
   * delivery". null: depends on the address (the default).
   */
  public async getFreeDeliveryFrom(order: OrderRecord): Promise<number | null> {
    return null;
  }

  /**
   * The delivery of a cart that has no address yet.
   *
   * An adapter whose price does not depend on the address (the default one: flat
   * DELIVERY_COST, MIN_DELIVERY_AMOUNT, FREE_DELIVERY_FROM) returns the full delivery
   * here, so the cart and the checkout show the real cost before the street is typed.
   * Core marks it `preliminary` and calculates it again once the address is set.
   *
   * null (the default): the price depends on the address. Core waits for it and the
   * cart gets only the free-delivery threshold (getFreeDeliveryFrom).
   */
  public async calculateWithoutAddress(order: OrderRecord): Promise<Delivery | null> {
    return null;
  }
}
