import { COMMON_SET_SETTING, commonSetIds } from "../../../menu/recommendations";
import { toId } from "../../../association-id";

/**
 * The page "Recommendations": the four kinds of links the cart's strip is made of
 * (`lib/menu/recommendations.ts`), read and written in one place - the forms of a dish and of a section
 * do not show them.
 */

export const RECOMMENDATIONS_RIGHT = "recommendations-manager";

export class Refusal extends Error {}

const ids = (rows: unknown): string[] => (Array.isArray(rows) ? rows : []).map(toId).filter((id): id is string => Boolean(id));

/** The ids sent, each once, as strings; none of `self`. */
function idList(value: unknown, self?: string): string[] {
  if (value !== undefined && !Array.isArray(value)) throw new Refusal("A list of ids is expected");
  return [...new Set((value as unknown[] ?? []).map((id) => String(id).trim()).filter((id) => id && id !== self))];
}

/**
 * Everything the page shows:
 *  - `dishes` - what may be linked: neither a modifier nor a variant, with its section, deleted ones too (a link
 *    may point at one - the page marks it);
 *  - `common` - the common set, in its order;
 *  - `groups` - the sections, each with its dishes, the sections it links and those linking it;
 *  - `links` - dish → dishes, only of the dishes that have them.
 */
export async function recommendationsForAdmin() {
  const groups = await Group.find!({ where: { isDeleted: false }, sort: "sortOrder ASC" })
    .populate("recommendedDishes")
    .populate("recommendations")
    .populate("recommendedBy");
  const sectionName = new Map(groups.map((group: any) => [String(group.id), group.name || String(group.id)]));
  // `as any`: Waterline's criteria types do not allow `null`
  const dishes = await Dish.find!({ where: { modifier: false, parentId: null } as any, sort: "name ASC" }).populate("recommendations");

  return {
    dishes: dishes.map((dish: any) => ({
      id: dish.id,
      name: dish.name || dish.id,
      section: sectionName.get(String(toId(dish.parentGroup))) ?? "",
      enable: dish.enable !== false,
      isDeleted: Boolean(dish.isDeleted),
    })),
    common: await commonSetIds(),
    groups: groups.map((group: any) => ({
      id: group.id,
      name: group.name || group.id,
      parentGroup: toId(group.parentGroup),
      enable: group.enable !== false,
      dishes: ids(group.recommendedDishes),
      groups: ids(group.recommendations),
      linkedBy: ids(group.recommendedBy),
    })),
    links: Object.fromEntries(
      dishes.filter((dish: any) => dish.recommendations?.length).map((dish: any) => [dish.id, ids(dish.recommendations)]),
    ),
  };
}

/**
 * Writes one kind of links, whole:
 *  - `{ kind: "common", dishes }` - the common set, in this order;
 *  - `{ kind: "group", id, dishes, groups }` - the dishes and the sections a section recommends;
 *  - `{ kind: "dish", id, dishes }` - the dishes a dish recommends.
 */
export async function saveRecommendations(body: any): Promise<void> {
  const kind = body?.kind;
  if (kind === "common") {
    await Settings.set(COMMON_SET_SETTING, { key: COMMON_SET_SETTING, value: idList(body.dishes) });
    return;
  }
  const id = String(body?.id ?? "").trim();
  if (kind === "group") {
    if (!id || !(await Group.findOne!({ id }))) throw new Refusal("The section is not found");
    await Group.replaceCollection!(id, "recommendedDishes").members(idList(body.dishes));
    await Group.replaceCollection!(id, "recommendations").members(idList(body.groups, id));
    return;
  }
  if (kind === "dish") {
    if (!id || !(await Dish.findOne!({ id }))) throw new Refusal("The dish is not found");
    await Dish.replaceCollection!(id, "recommendations").members(idList(body.dishes, id));
    return;
  }
  throw new Refusal("Unknown kind of recommendations");
}
