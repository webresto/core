import { Adapter } from "../../adapters";
import { Delivery, DeliveryCoordinate } from "../../interfaces/Delivery";

/**
 * The time of a delivery as the RMS tells it (`RMSAdapter.deliveryTimeMinutes`): an RMS that names the kitchen of an
 * address knows how long it delivers there better than a zone drawn on the site, so its time is the delivery's.
 *
 * In one function because two places give the time of the same address: `Order.countCart` counting a cart and
 * `deliveryForAddress` answering the address form - two answers would be two promises to one customer.
 *
 * A refused delivery, no coordinate, no RMS installed, an RMS that has no time or does not answer - the delivery as it
 * is, with the zone's time: the time is a promise to the customer, not a condition of the order.
 */
export async function withRmsDeliveryTime(delivery: Delivery, coordinate: DeliveryCoordinate | null | undefined): Promise<Delivery> {
  if (!delivery?.allowed || !coordinate) return delivery;
  let minutes: number | null;
  try {
    minutes = await (await Adapter.getRMSAdapter()).deliveryTimeMinutes({ coordinate });
  } catch (error) {
    return delivery;
  }
  return typeof minutes === "number" && minutes > 0 ? { ...delivery, deliveryTimeMinutes: minutes } : delivery;
}
