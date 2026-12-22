import { Adapter } from "../../adapters";
import type { MenuContext } from "../../interfaces/Menu";
import type { DishRecord } from "../../models/Dish";
import type { GroupRecord } from "../../models/Group";
import { toId } from "../association-id";
import { firstOnce, pickFill, shuffleBySeed, sortByIds } from "./recommendation-order";

/**
 * What the cart suggests to add ("We recommend adding" of the storefront).
 *
 * Five kinds of links feed it, set on the page "Recommendations" of the admin panel, from the most
 * precise to the coarsest:
 *
 *   1. dish → dishes: what the dishes of the cart recommend (`Dish.recommendations`);
 *   2. dish → sections: dishes of the sections linked to the dishes of the cart (`RECOMMENDED_DISH_GROUPS`);
 *   3. section → dishes: what their sections recommend (`Group.recommendedDishes`);
 *   4. the common set: what the restaurant offers every cart, in its order (`RECOMMENDED_FORCE_DISHES`);
 *   5. section → section: the dishes of the sections linked to theirs, both ways (`Group.recommendations`).
 *
 * A dish comes once, at its highest place; a dish of the cart is not offered; neither is a variant
 * (the menu shows its box) nor what the menu cannot sell in the order's context. Inside the kinds 1, 2, 3
 * and 5 the links have no order of their own — they get the fixed order of the cart
 * (`recommendation-order.ts`). Found fewer than three, and the menu fills in at random — the same
 * cart, the same fill.
 */

/** The most the strip shows. */
export const RECOMMENDATIONS_LIMIT = 24;
/** Found fewer than this many, and the menu fills in. */
const FILL_BELOW = 3;
/** How many dishes the fill adds. */
const FILL_COUNT = 8;

/** The setting with the common set: dish ids, in the restaurant's order. */
export const COMMON_SET_SETTING = "RECOMMENDED_FORCE_DISHES";

/** The setting with dish → sections links: `{ [dishId]: groupId[] }`. */
export const DISH_GROUPS_SETTING = "RECOMMENDED_DISH_GROUPS";

/** A dish that may be recommended: neither a modifier nor a variant, not deleted, switched on. */
export const RECOMMENDABLE = { modifier: false, isDeleted: false, enable: true, parentId: null } as const;

/** The common set: the ids of the setting, in its order. */
export async function commonSetIds(): Promise<string[]> {
  const value = await Settings.get(COMMON_SET_SETTING);
  return Array.isArray(value) ? value.map(String) : [];
}

/** Sections linked to dishes: `{ [dishId]: groupId[] }`, non-empty lists of unique string ids. */
export async function dishGroupMap(): Promise<Record<string, string[]>> {
  const raw = await Settings.get(DISH_GROUPS_SETTING);
  let parsed: unknown = raw;
  if (typeof raw === "string") {
    try {
      parsed = JSON.parse(raw);
    } catch {
      return {};
    }
  }
  if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) return {};
  const map: Record<string, string[]> = {};
  for (const [dishId, list] of Object.entries(parsed as Record<string, unknown>)) {
    if (!Array.isArray(list)) continue;
    const ids = [...new Set(list.map((id) => String(id).trim()).filter(Boolean))];
    if (ids.length) map[dishId] = ids;
  }
  return map;
}

/** The sections a section recommends and is recommended by, switched on and not deleted. */
function linkedGroupIds(groups: GroupRecord[]): string[] {
  const linked = groups.flatMap((group) => [
    ...((group.recommendations ?? []) as GroupRecord[]),
    ...((group.recommendedBy ?? []) as GroupRecord[]),
  ]);
  return [...new Set(linked.filter((group) => !group.isDeleted && group.enable !== false).map((group) => String(group.id)))];
}

/** The fill: the menu (or the tree of `RECOMMENDED_GROUPID_FOR_ORDER`), without what is excluded. */
async function fillCandidates(excluded: string[]): Promise<DishRecord[]> {
  const rootId = await Settings.get("RECOMMENDED_GROUPID_FOR_ORDER");
  const tree = rootId ? await Group.getMenuTree(await Group.find!({ id: rootId })) : await Group.getMenuTree();
  if (!tree.length) return [];
  const where: Record<string, unknown> = { ...RECOMMENDABLE, parentGroup: tree };
  if (excluded.length) where.id = { nin: excluded };
  return Dish.find!({ where });
}

/**
 * The recommendations of an order (none — of an empty cart), in the strip's order, at most
 * `RECOMMENDATIONS_LIMIT`. `context` is the order's menu context: what it cannot sell is dropped.
 */
export async function recommendedForOrder(orderId: string | null, context: MenuContext): Promise<DishRecord[]> {
  const seed = orderId ?? "";
  const lines = orderId ? await OrderDish.find!({ order: orderId }).populate("dish") : [];

  // A line of a variant counts as its box: recommendations are set at the box, as on the menu.
  const boxIds = [...new Set(lines.map((line: any) => toId(line.parentDish) ?? toId(line.dish)).filter(Boolean) as string[])];
  const inCart = new Set([...boxIds, ...(lines.map((line: any) => toId(line.dish)).filter(Boolean) as string[])]);
  // A variant lies in the section of its box.
  const groupIds = [...new Set(lines.map((line: any) => toId(line.dish?.parentGroup)).filter(Boolean) as string[])];

  const dishes: DishRecord[] = boxIds.length
    ? await Dish.find!({ id: boxIds }).populate("recommendations", { where: RECOMMENDABLE })
    : [];
  const groups: GroupRecord[] = groupIds.length
    ? await Group.find!({ id: groupIds })
        .populate("recommendedDishes", { where: RECOMMENDABLE })
        .populate("recommendations")
        .populate("recommendedBy")
    : [];

  const byDish = dishes.flatMap((dish) => (dish.recommendations ?? []) as DishRecord[]);
  const dishGroups = boxIds.length ? await dishGroupMap() : {};
  const rawDishGroupIds = [...new Set(boxIds.flatMap((id) => dishGroups[id] ?? []))];
  const activeDishGroups: GroupRecord[] = rawDishGroupIds.length
    ? await Group.find!({ where: { id: rawDishGroupIds, isDeleted: false } as any })
    : [];
  const dishLinkedGroupIds = activeDishGroups.filter((group) => group.enable !== false).map((group) => String(group.id));
  const byDishGroup: DishRecord[] = dishLinkedGroupIds.length
    ? await Dish.find!({ where: { ...RECOMMENDABLE, parentGroup: dishLinkedGroupIds } as any })
    : [];
  const byGroup = groups.flatMap((group) => (group.recommendedDishes ?? []) as DishRecord[]);
  const commonIds = await commonSetIds();
  const common = commonIds.length ? sortByIds(await Dish.find!({ where: { ...RECOMMENDABLE, id: commonIds } as any }), commonIds) : [];
  const linked = linkedGroupIds(groups);
  const byLinkedGroup: DishRecord[] = linked.length ? await Dish.find!({ where: { ...RECOMMENDABLE, parentGroup: linked } as any }) : [];

  const menu = await Adapter.get("menu");
  let result = await menu.filterProducts(
    firstOnce(
      [
        ...shuffleBySeed(byDish, seed),
        ...shuffleBySeed(byDishGroup, seed),
        ...shuffleBySeed(byGroup, seed),
        ...common,
        ...shuffleBySeed(byLinkedGroup, seed),
      ],
      inCart,
    ),
    context,
  );

  if (result.length < FILL_BELOW) {
    const candidates = await fillCandidates([...inCart, ...result.map((dish) => String(dish.id))]);
    result = result.concat(await menu.filterProducts(pickFill(candidates, FILL_COUNT, seed), context));
  }

  return result.slice(0, RECOMMENDATIONS_LIMIT);
}
