function asNumber(value: unknown, fallback = 0): number {
  const numeric = Number(value);
  return Number.isFinite(numeric) ? numeric : fallback;
}

/**
 * Returns the populated line items (`OrderDish`) of an order for the read-only
 * `order-dishes-viewer` control on the Order edit/view form.
 */
export default async function GetOrderDishesController(req: any, res: any) {
  try {
    if (req.adminizer?.config?.auth?.enable && !req.user) {
      return res.status(401).json({ error: "Unauthorized" });
    }
    const helper = req.adminizer?.accessRightsHelper;
    if (helper && !helper.hasPermission("read-order-model", req.user)) {
      return res.status(403).json({ error: "Forbidden" });
    }

    const orderId = String(req.query?.orderId || "").trim();
    if (!orderId) {
      return res.status(400).json({ error: "Order ID is required" });
    }

    const rows = await OrderDish.find!({ order: orderId })
      .populate("dish")
      .populate("cookingPoint")
      .sort("createdAt ASC");

    const items = (rows || []).map((row: any) => {
      const dish = row?.dish && typeof row.dish === "object" ? row.dish : null;
      const cookingPoint = row?.cookingPoint && typeof row.cookingPoint === "object" ? row.cookingPoint : null;
      const modifiers = Array.isArray(row?.modifiers)
        ? row.modifiers.map((mod: any) => {
            const modDish = mod?.dish && typeof mod.dish === "object" ? mod.dish : null;
            return {
              name: String(modDish?.name || modDish?.title || mod?.name || mod?.rmsId || mod?.id || "-"),
              amount: asNumber(mod?.amount, 1),
              price: asNumber(mod?.price ?? mod?.itemPrice ?? mod?.cost, 0),
            };
          })
        : [];

      return {
        id: row?.id,
        dishId: dish?.id ? String(dish.id) : (typeof row?.dish === "string" ? row.dish : null),
        name: String(dish?.name || dish?.title || (typeof row?.dish === "string" ? row.dish : "-")),
        amount: asNumber(row?.amount, 1),
        itemPrice: asNumber(row?.itemPrice, 0),
        itemTotal: asNumber(row?.itemTotal, 0),
        itemTotalBeforeDiscount: asNumber(row?.itemTotalBeforeDiscount, 0),
        discountTotal: asNumber(row?.discountTotal, 0),
        discountMessage: row?.discountMessage ? String(row.discountMessage) : "",
        weight: asNumber(row?.weight, 0),
        totalWeight: asNumber(row?.totalWeight, 0),
        comment: row?.comment ? String(row.comment) : "",
        addedBy: row?.addedBy ? String(row.addedBy) : "",
        cookingPointTitle: cookingPoint?.title ? String(cookingPoint.title) : "",
        modifiers,
      };
    });

    return res.json({ items });
  } catch (error: any) {
    sails.log.error("Get order dishes error", error);
    return res.status(500).json({ error: error?.message || "Failed to load order dishes" });
  }
}
