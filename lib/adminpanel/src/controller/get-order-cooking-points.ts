import { parseBoolean } from "../../../settings/value";

/**
 * Returns the list of all places (kitchens) and whether direct editing of
 * `Order.cookingPoints` is currently enabled (`ADMIN_ORDER_DIRECT_EDIT` +
 * `update-order-model` permission). Used by the `cooking-points-viewer` control
 * on the Order edit/view form.
 */
export default async function GetOrderCookingPointsController(req: any, res: any) {
  try {
    if (req.adminizer?.config?.auth?.enable && !req.user) {
      return res.status(401).json({ error: "Unauthorized" });
    }
    const helper = req.adminizer?.accessRightsHelper;
    if (helper && !helper.hasPermission("read-order-model", req.user)) {
      return res.status(403).json({ error: "Forbidden" });
    }

    const places = await Place.find!({ sort: "title ASC" });
    const rawSetting = await Settings.get("ADMIN_ORDER_DIRECT_EDIT");
    const directEdit = rawSetting === true || parseBoolean(typeof rawSetting === "string" ? rawSetting : undefined) === true;
    const canUpdate = !helper || helper.hasPermission("update-order-model", req.user);

    return res.json({
      editable: directEdit && canUpdate,
      places: (places || []).map((place: any) => ({
        id: String(place.id),
        title: String(place.title || place.id),
        address: place.address ? String(place.address) : "",
        enable: Boolean(place.enable),
        isCookingPoint: Boolean(place.isCookingPoint),
      })),
    });
  } catch (error: any) {
    sails.log.error("Get order cooking points error", error);
    return res.status(500).json({ error: error?.message || "Failed to load cooking points" });
  }
}
