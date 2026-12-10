import { expect } from "chai";
import { resetDatabase, withSettings } from "../../support/reset";
import { add, checkout, deliverTo, newBasket, thrown, updateOrder } from "../../support/storefront";

/**
 * A delivery basket before the address: when the address cannot change the
 * price — every serving zone has the same terms — the cart and the checkout
 * show the delivery already (`calculateWithoutAddress`, `preliminary`). Zones
 * with different terms wait for the address, as before.
 *
 *   Zone 1 and Zone 2: delivery 170, minimum 600, free from 1000. Dish 1 costs 100.
 */
describe("Delivery without an address", function () {
  const ZONE_1 = [[9, 9], [10, 9], [10, 11], [9, 11], [9, 9]];
  const ZONE_2 = [[10, 9], [11, 9], [11, 11], [10, 11], [10, 9]];
  const TERMS = { deliveryCost: 170, minOrderTotal: 600, freeDeliveryFrom: 1000, minDeliveryTime: 40 };
  const HARD = { SOFT_DELIVERY_CALCULATION: false };

  let dish: string;
  let zone2: string;

  before(async function () {
    await resetDatabase();
    const city = await City.create({ name: "City 1" }).fetch();
    await Place.create({
      title: "Kitchen 1", city: city.id, coordinate: { lat: 10, lon: 9.5 }, enable: true,
      isCookingPoint: true, isPickupPoint: true, hasDiningArea: false,
    }).fetch();
    await DeliveryZone.create({ name: "Zone 1", polygon: ZONE_1, ...TERMS }).fetch();
    const group = await Group.create({ name: "Group 1" }).fetch();
    dish = (await Dish.create({ name: "Dish 1", price: 100, enable: true, parentGroup: group.id }).fetch()).id;
  });

  /** A delivery basket of `amount` Dish 1, no address. */
  async function basket(amount: number) {
    const id = await newBasket();
    await add(id, dish, amount);
    return updateOrder(id, { serviceType: "delivery", address: null, pickupPoint: null });
  }

  it("one zone: below the minimum the cart says so, with the zone's numbers", async function () {
    await withSettings(HARD, async () => {
      const order = await basket(3);
      expect(order.delivery).to.include({ preliminary: true, allowed: false, minOrderTotal: 600, freeDeliveryFrom: 1000, deliveryCost: 170 });
      expect(order.total).to.equal(300);
    });
  });

  it("one zone: the cost goes into the total before the street is typed", async function () {
    await withSettings(HARD, async () => {
      const order = await basket(7);
      expect(order.delivery).to.include({ preliminary: true, allowed: true, cost: 170, zoneName: "Zone 1" });
      expect(order.total).to.equal(870);
    });
  });

  it("one zone: free from the threshold", async function () {
    await withSettings(HARD, async () => {
      const order = await basket(10);
      expect(order.delivery).to.include({ preliminary: true, allowed: true, cost: 0 });
      expect(order.total).to.equal(1000);
    });
  });

  it("checkout still wants the address, and with it the delivery is no longer preliminary", async function () {
    await withSettings(HARD, async () => {
      const order = await basket(7);
      expect(await thrown(checkout(order.id))).to.not.equal(null);

      const addressed = await deliverTo(order.id, { city: "City 1", formatted: "Street 1", home: "1", coordinate: { lat: 10, lon: 9.5 } });
      expect(addressed.delivery.preliminary).to.equal(undefined);
      expect(addressed.delivery).to.include({ allowed: true, cost: 170, zoneName: "Zone 1" });
    });
  });

  it("two zones with the same terms: priced, but no zone is named", async function () {
    zone2 = (await DeliveryZone.create({ name: "Zone 2", polygon: ZONE_2, ...TERMS }).fetch()).id;
    await withSettings(HARD, async () => {
      const order = await basket(7);
      expect(order.delivery).to.include({ preliminary: true, allowed: true, cost: 170 });
      expect(order.delivery.zoneName).to.equal(undefined);
      expect(order.total).to.equal(870);
    });
  });

  it("two zones with different terms: nothing until the address, as before", async function () {
    await DeliveryZone.update({ id: zone2 }, { id: zone2, deliveryCost: 250 }).fetch();
    await withSettings(HARD, async () => {
      const order = await basket(7);
      expect(order.delivery?.preliminary).to.equal(undefined);
      expect(order.total).to.equal(700);
    });
  });
});
