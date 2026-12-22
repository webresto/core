import { toId } from "../association-id";
import { COMMON_SET_SETTING, DISH_GROUPS_SETTING, commonSetIds, dishGroupMap } from "./recommendations";

/**
 * The links the cart's strip is made of (`recommendations.ts`), read and written whole: by the page "Recommendations"
 * of the admin and by the MCP tools `recommendations-*` - the forms of a dish and of a section do not show them.
 */

export class Refusal extends Error {}

const ids = (rows: unknown): string[] => (Array.isArray(rows) ? rows : []).map(toId).filter((id): id is string => Boolean(id));

/** The ids sent, each once, as strings; none of `self`. */
function idList(value: unknown, self?: string): string[] {
  if (!Array.isArray(value)) throw new Refusal("A list of ids is expected");
  return [...new Set(value.map((id) => String(id).trim()).filter((id) => id && id !== self))];
}

/**
 * The dishes a link may point at: neither a modifier nor a variant (a variant is recommended by its box). One switched
 * off or deleted is let through - a link kept to it stays when its list is saved again.
 */
async function linkableDishes(list: string[]): Promise<string[]> {
  if (!list.length) return list;
  // `as any`: Waterline's criteria types do not allow `null`
  const found = new Set((await Dish.find!({ where: { id: list, modifier: false, parentId: null } as any })).map((dish: any) => String(dish.id)));
  const wrong = list.filter((id) => !found.has(id));
  if (wrong.length) throw new Refusal(`Not dishes a recommendation may point at: ${wrong.join(", ")}`);
  return list;
}

async function existingGroups(list: string[]): Promise<string[]> {
  if (!list.length) return list;
  const found = new Set((await Group.find!({ id: list })).map((group: any) => String(group.id)));
  const wrong = list.filter((id) => !found.has(id));
  if (wrong.length) throw new Refusal(`Not sections: ${wrong.join(", ")}`);
  return list;
}

/**
 * Everything there is:
 *  - `dishes` - what may be linked: neither a modifier nor a variant, with its section, deleted ones too (a link
 *    may point at one - the page marks it);
 *  - `common` - the common set, in its order;
 *  - `groups` - the sections, each with its dishes, the sections it links and those linking it;
 *  - `links` - dish → dishes, only of the dishes that have them;
 *  - `dishGroups` - dish → sections, only of the dishes that have them.
 */
export async function recommendationLinks() {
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
    dishGroups: await dishGroupMap(),
  };
}

/**
 * Writes one kind of links, each list whole:
 *  - `{ kind: "common", dishes }` - the common set, in this order;
 *  - `{ kind: "group", id, dishes?, groups? }` - the dishes and the sections a section recommends; a list not sent
 *    is left as it is;
 *  - `{ kind: "dish", id, dishes?, groups? }` - the dishes and the sections a dish recommends; a list not sent
 *    is left as it is.
 * An empty list clears. An id of no dish a link may point at, or of no section, refuses the whole write.
 */
export async function saveRecommendationLinks(body: any): Promise<void> {
  const kind = body?.kind;
  if (kind === "common") {
    await Settings.set(COMMON_SET_SETTING, { key: COMMON_SET_SETTING, value: await linkableDishes(idList(body.dishes)) });
    return;
  }
  const id = String(body?.id ?? "").trim();
  if (kind === "group") {
    if (!id || !(await Group.findOne!({ id }))) throw new Refusal("The section is not found");
    if (body.dishes === undefined && body.groups === undefined) throw new Refusal("A list of ids is expected");
    const dishes = body.dishes === undefined ? null : await linkableDishes(idList(body.dishes));
    const groups = body.groups === undefined ? null : await existingGroups(idList(body.groups, id));
    if (dishes) await Group.replaceCollection!(id, "recommendedDishes").members(dishes);
    if (groups) await Group.replaceCollection!(id, "recommendations").members(groups);
    return;
  }
  if (kind === "dish") {
    if (!id || !(await Dish.findOne!({ id }))) throw new Refusal("The dish is not found");
    if (body.dishes === undefined && body.groups === undefined) throw new Refusal("A list of ids is expected");
    const dishes = body.dishes === undefined ? null : await linkableDishes(idList(body.dishes, id));
    const groups = body.groups === undefined ? null : await existingGroups(idList(body.groups));
    if (dishes) await Dish.replaceCollection!(id, "recommendations").members(dishes);
    if (groups) {
      const map = await dishGroupMap();
      if (groups.length) map[id] = groups;
      else delete map[id];
      await Settings.set(DISH_GROUPS_SETTING, { key: DISH_GROUPS_SETTING, value: map });
    }
    return;
  }
  throw new Refusal("Unknown kind of recommendations");
}
