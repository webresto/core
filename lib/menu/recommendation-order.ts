import { createHash } from "crypto";

/**
 * The order of the cart's recommendations — the pure part of `recommendations.ts`.
 *
 * The strip is read again on every change of the kitchen and of the menu (an ERP sync every few
 * minutes), so a `Math.random` order made it jump under the visitor's eyes. The order here looks
 * random but is fixed by a seed — the id of the order: the same cart gets the same strip every time,
 * and a dish that drops out leaves the others where they were.
 */

interface WithId {
  id?: unknown;
}

/** The items in an order fixed by the seed: by the hash of the seed and the id. */
export function shuffleBySeed<T extends WithId>(items: T[], seed: string): T[] {
  return items
    .map((item) => ({ item, key: createHash("sha1").update(`${seed}:${String(item.id)}`).digest("hex") }))
    .sort((a, b) => (a.key < b.key ? -1 : a.key > b.key ? 1 : 0))
    .map(({ item }) => item);
}

/** The items in the order of the ids; an id without an item is skipped. */
export function sortByIds<T extends WithId>(items: T[], ids: string[]): T[] {
  const byId = new Map(items.map((item) => [String(item.id), item]));
  return ids.map((id) => byId.get(String(id))).filter((item): item is T => Boolean(item));
}

/** Each id once, at its first place, and none of the excluded. */
export function firstOnce<T extends WithId>(items: T[], excluded: ReadonlySet<string> = new Set()): T[] {
  const seen = new Set(excluded);
  return items.filter((item) => {
    const id = String(item.id);
    if (seen.has(id)) return false;
    seen.add(id);
    return true;
  });
}

/**
 * The random fill of a strip that found too little: `count` dishes of the middle of the menu's prices
 * (20–80% of the dearest — neither a sauce nor a set), in the order of the seed. All of them when there
 * are no more than `count` or the middle is empty.
 */
export function pickFill<T extends WithId & { price?: number | null }>(dishes: T[], count: number, seed: string): T[] {
  if (count <= 0 || dishes.length === 0) return [];
  if (dishes.length <= count) return shuffleBySeed(dishes, seed);
  const maxPrice = Math.max(...dishes.map((dish) => Number(dish.price) || 0));
  const middle = dishes.filter((dish) => {
    const price = Number(dish.price) || 0;
    return price >= maxPrice * 0.2 && price <= maxPrice * 0.8;
  });
  return shuffleBySeed(middle.length ? middle : dishes, seed).slice(0, count);
}
