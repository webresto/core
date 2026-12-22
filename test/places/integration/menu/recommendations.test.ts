import { expect } from "chai";
import { Adapter } from "../../../../adapters";
import { recommendedForOrder } from "../../../../lib/menu/recommendations";
import { resetDatabase, withSettings } from "../../support/reset";
import { newBasket } from "../../support/storefront";

/**
 * The cart's recommendations (`lib/menu/recommendations.ts`): dish → dishes, section → dishes, the
 * common set, section → section, in this order; a dish once, at its highest place; none of the cart,
 * no variant, nothing switched off; the random fill only when fewer than three were found - the same
 * for the same cart. No kitchens: the menu drops nothing.
 *
 *   Group 1: Dish 1 (in the cart). Group 2: Dish 7. Group 3: Dish 2 … Dish 6, Dish 8.
 */
describe("Recommendations of the cart", function () {
  let group1: string;
  let group2: string;
  let group3: string;
  const dish: Record<string, string> = {};

  const create = async (name: string, group: string, values: Record<string, unknown> = {}): Promise<string> =>
    (await Dish.create!({ name, price: 500, enable: true, parentGroup: group, ...values } as any).fetch()).id as string;
  const recommended = async (orderId: string | null): Promise<string[]> => {
    const menu = await Adapter.get("menu");
    const order = orderId ? await Order.findOne!({ id: orderId }) : null;
    return (await recommendedForOrder(orderId, await menu.resolveContext({ order, cookingPointId: null }))).map((row) => row.name);
  };
  const basketWith = async (...dishIds: string[]): Promise<string> => {
    const orderId = await newBasket();
    for (const id of dishIds) await OrderDish.create!({ order: orderId, dish: id, amount: 1 } as any).fetch();
    return orderId;
  };

  beforeEach(async function () {
    await resetDatabase();
    group1 = (await Group.create!({ name: "Group 1", enable: true }).fetch()).id as string;
    group2 = (await Group.create!({ name: "Group 2", enable: true }).fetch()).id as string;
    group3 = (await Group.create!({ name: "Group 3", enable: true }).fetch()).id as string;
    dish["Dish 1"] = await create("Dish 1", group1);
    for (const name of ["Dish 2", "Dish 3", "Dish 4", "Dish 5", "Dish 6", "Dish 8"]) dish[name] = await create(name, group3);
    dish["Dish 7"] = await create("Dish 7", group2);
  });

  it("dish, then dish-linked sections, then section, then the common set, then the linked section - each once, none of the cart", async function () {
    const group4 = (await Group.create!({ name: "Group 4", enable: true }).fetch()).id as string;
    const dish9 = await create("Dish 9", group4);
    await Dish.addToCollection!(dish["Dish 1"], "recommendations", [dish["Dish 2"], dish["Dish 3"]]);
    await Group.addToCollection!(group1, "recommendedDishes", [dish["Dish 4"], dish["Dish 2"], dish9]);
    await Group.addToCollection!(group1, "recommendations", [group2]);
    const orderId = await basketWith(dish["Dish 1"]);

    const names = await withSettings(
      {
        RECOMMENDED_DISH_GROUPS: { [dish["Dish 1"]]: [group4] },
        RECOMMENDED_FORCE_DISHES: [dish["Dish 6"], dish["Dish 1"], dish["Dish 5"]],
      },
      () => recommended(orderId),
    );

    expect(names.slice(0, 2)).to.have.members(["Dish 2", "Dish 3"]);
    expect(names.slice(2)).to.deep.equal(["Dish 9", "Dish 4", "Dish 6", "Dish 5", "Dish 7"]);
  });

  it("ignores switched-off and deleted sections linked to a dish, and inherits links from a variant box", async function () {
    const offGroup = (await Group.create!({ name: "Off Group", enable: false }).fetch()).id as string;
    await create("Hidden Dish", offGroup);
    const boxId = await create("Box 10", group1, { price: 0, variants: { options: [{ key: "size", name: "Size", values: [{ value: 20, title: "20 cm" }] }], mappings: [{ values: { size: 20 }, price: 400, isDefault: true }] } });
    const variant = (await Dish.find!({ parentId: boxId }))[0];
    const orderId = await newBasket();
    await OrderDish.create!({ order: orderId, dish: variant.id, parentDish: boxId, amount: 1 } as any).fetch();

    const names = await withSettings(
      {
        RECOMMENDED_DISH_GROUPS: { [boxId]: [group2, offGroup] },
        RECOMMENDED_FORCE_DISHES: [dish["Dish 5"], dish["Dish 6"]],
      },
      () => recommended(orderId),
    );

    expect(names).to.deep.equal(["Dish 7", "Dish 5", "Dish 6"]);
  });

  it("a section linked from the other side recommends too", async function () {
    await Group.addToCollection!(group2, "recommendations", [group1]);
    await Group.addToCollection!(group1, "recommendedDishes", [dish["Dish 4"], dish["Dish 5"]]);
    const names = await recommended(await basketWith(dish["Dish 1"]));
    expect(names.slice(0, 2)).to.have.members(["Dish 4", "Dish 5"]);
    expect(names[2]).to.equal("Dish 7");
  });

  it("the common set leads an empty cart, in its order", async function () {
    const names = await withSettings({ RECOMMENDED_FORCE_DISHES: [dish["Dish 5"], dish["Dish 2"], dish["Dish 8"]] }, () => recommended(null));
    expect(names).to.deep.equal(["Dish 5", "Dish 2", "Dish 8"]);
  });

  it("offers no variant, nothing switched off, deleted or a modifier", async function () {
    const boxId = await create("Dish 9", group3, { price: 0, variants: { options: [{ key: "size", name: "Size", values: [{ value: 20, title: "20 cm" }] }], mappings: [{ values: { size: 20 }, price: 400, isDefault: true }] } });
    const variant = (await Dish.find!({ parentId: boxId }))[0];
    await Dish.update!({ id: dish["Dish 3"] }, { enable: false });
    await Dish.update!({ id: dish["Dish 4"] }, { isDeleted: true });
    const modifier = await create("Modifier 1", group3, { modifier: true });
    await Dish.addToCollection!(dish["Dish 1"], "recommendations", [boxId, variant.id as string, dish["Dish 2"], dish["Dish 3"], dish["Dish 4"], modifier]);

    const names = await recommended(await basketWith(dish["Dish 1"]));
    expect(names.slice(0, 2)).to.have.members(["Dish 9", "Dish 2"]);
    expect(names).to.not.include.members(["Dish 9, 20 cm", "Dish 3", "Dish 4", "Modifier 1"]);
  });

  it("a line of a variant takes the links of its box, and the box is not offered back", async function () {
    const boxId = await create("Dish 9", group1, { price: 0, variants: { options: [{ key: "size", name: "Size", values: [{ value: 20, title: "20 cm" }] }], mappings: [{ values: { size: 20 }, price: 400, isDefault: true }] } });
    const variant = (await Dish.find!({ parentId: boxId }))[0];
    await Dish.addToCollection!(boxId, "recommendations", [dish["Dish 2"], dish["Dish 5"], dish["Dish 8"]]);
    await Group.addToCollection!(group1, "recommendedDishes", [boxId]);
    const orderId = await newBasket();
    await OrderDish.create!({ order: orderId, dish: variant.id, parentDish: boxId, amount: 1 } as any).fetch();

    expect(await recommended(orderId)).to.have.members(["Dish 2", "Dish 5", "Dish 8"]);
  });

  it("too few found - the menu fills in, the same for the same cart", async function () {
    const orderId = await basketWith(dish["Dish 1"]);
    const once = await recommended(orderId);
    expect(once.length).to.be.within(3, 8);
    expect(once).to.not.include("Dish 1");
    expect(await recommended(orderId)).to.deep.equal(once);
  });
});
