import Decimal from "decimal.js";
import type { DishRecord } from "../../models/Dish";
import type { OrderDishRecord } from "../../models/OrderDish";
import type {} from "../../interfaces/globalTypes";

export const CUTLERY_SOURCE = "cutlery";

const pendingUpdates = new Map<string, Promise<OrderDishRecord[]>>();

export async function getCutleryDish(id: string): Promise<DishRecord | undefined> {
  if (!id) return;
  const dish = await Dish.findOne({ id });
  if (dish && !dish.isDeleted && dish.enable !== false && !dish.modifier) return dish;
}

export async function syncCutlery(orderId: string, dishes: OrderDishRecord[]): Promise<OrderDishRecord[]> {
  const previous = pendingUpdates.get(orderId);
  const enabled = await Settings.get("ORDER_CUTLERY_AS_DISH");
  if (!enabled && !previous && !pendingUpdates.has(orderId) && !dishes.some(row => row.addedBy === CUTLERY_SOURCE)) {
    return dishes;
  }

  const update = Promise.resolve(pendingUpdates.get(orderId)).catch(() => undefined).then(async () => {
    const order = await Order.findOne({ id: orderId });
    const rows = await OrderDish.find({ where: { order: orderId }, sort: "id ASC" }).populate("dish");
    if (order.state !== "CART" || order.paid) return rows;

    const cutleryRows = rows.filter(row => row.addedBy === CUTLERY_SOURCE);
    const otherRows = rows.filter(row => row.addedBy !== CUTLERY_SOURCE);
    const hasFood = otherRows.some(row => {
      const dish = row.dish as DishRecord;
      return row.addedBy === "user" && row.amount > 0 && dish && dish.enable !== false
        && !dish.isDeleted && !dish.notForSale && (dish.balance === -1 || Math.abs(dish.balance) >= row.amount);
    });
    const persons = Number(order.personsCount);
    const enabled = await Settings.get("ORDER_CUTLERY_AS_DISH");
    const dish = enabled && hasFood && Number.isSafeInteger(persons) && persons > 0
      ? await getCutleryDish(await Settings.get("ORDER_CUTLERY_DISH_ID"))
      : undefined;
    const available = dish && (dish.balance === -1 || Math.abs(dish.balance) >= persons);
    const current = available ? cutleryRows.find(row => (row.dish as DishRecord)?.id === dish.id) : undefined;
    const staleIds = cutleryRows.filter(row => row.id !== current?.id).map(row => row.id);
    if (staleIds.length) await OrderDish.destroy({ id: staleIds });
    if (!available) return otherRows;

    const configuredFreeCount = Number(await Settings.get("ORDER_CUTLERY_FREE_COUNT"));
    const freeCount = Number.isInteger(configuredFreeCount) && configuredFreeCount >= 0 ? configuredFreeCount : 0;
    const paidCount = Math.max(0, persons - freeCount);
    const itemTotal = new Decimal(dish.notForSale ? 0 : dish.price).times(paidCount);
    const quantityAndPrice = {
      amount: persons,
      itemTotal: itemTotal.toNumber(),
      itemPrice: itemTotal.div(persons).toNumber(),
    };

    if (current) {
      if (current.amount !== persons || current.itemTotal !== quantityAndPrice.itemTotal || current.itemPrice !== quantityAndPrice.itemPrice) {
        await OrderDish.update({ id: current.id }, quantityAndPrice);
        Object.assign(current, quantityAndPrice);
      }
      return [...otherRows, current];
    }
    const row = await OrderDish.create({
      order: orderId,
      dish: dish.id,
      ...quantityAndPrice,
      addedBy: CUTLERY_SOURCE,
      modifiers: [],
      comment: "",
    }).fetch();
    return [...otherRows, { ...row, dish }];
  });

  pendingUpdates.set(orderId, update);
  try {
    return await update;
  } finally {
    if (pendingUpdates.get(orderId) === update) pendingUpdates.delete(orderId);
  }
}
