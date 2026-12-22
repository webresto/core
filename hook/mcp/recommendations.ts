import { recommendationLinks, saveRecommendationLinks } from '../../lib/menu/recommendation-links';

declare const mcp: any;

/**
 * The cart's recommendations, as the page "Recommendations" of the admin edits them: the common set, dish → dishes,
 * section → dishes, section → sections (both ways). How the strip is made of them - `lib/menu/recommendations.ts`.
 */

type Named = { id: string; name: string; unavailable?: true };

async function overview(catalog: boolean) {
    const all = await recommendationLinks();
    const dishById = new Map(all.dishes.map((dish: any) => [String(dish.id), dish]));
    const groupById = new Map(all.groups.map((group: any) => [String(group.id), group]));
    const dish = (id: string): Named => {
        const found: any = dishById.get(id);
        if (!found) return { id, name: id, unavailable: true };
        return !found.enable || found.isDeleted ? { id, name: found.name, unavailable: true } : { id, name: found.name };
    };
    const group = (id: string): Named => {
        const found: any = groupById.get(id);
        return found ? { id, name: found.name } : { id, name: id, unavailable: true };
    };

    const dishIds = [...new Set([...Object.keys(all.links), ...Object.keys(all.dishGroups)])];

    return {
        common: all.common.map(dish),
        groups: all.groups
            .filter((item: any) => item.dishes.length || item.groups.length || item.linkedBy.length)
            .map((item: any) => ({
                id: item.id,
                name: item.name,
                dishes: item.dishes.map(dish),
                groups: item.groups.map(group),
                linkedBy: item.linkedBy.map(group),
            })),
        dishes: dishIds.map((id) => ({
            ...dish(id),
            section: (dishById.get(id) as any)?.section ?? '',
            recommends: (all.links[id] ?? []).map(dish),
            groups: (all.dishGroups[id] ?? []).map(group),
        })),
        ...(catalog
            ? {
                catalog: {
                    dishes: all.dishes.filter((item: any) => item.enable && !item.isDeleted).map((item: any) => ({ id: item.id, name: item.name, section: item.section })),
                    groups: all.groups.map((item: any) => ({ id: item.id, name: item.name, parentGroup: item.parentGroup })),
                },
            }
            : {}),
    };
}

export function registerRecommendationsTools() {
    if (process.env.MCP_ENABLED !== 'true' && process.env.MCP_INTERNAL_ENABLED !== 'true') return;

    mcp.registerTool({
        name: 'recommendations-get',
        group: 'recommendations',
        description:
            'What the cart recommends ("We recommend adding"): the common set in its order, the sections with their links '
            + '(dishes, linked sections, sections linking them) and the dishes with theirs, by id and name; a dish switched off '
            + 'or deleted is marked unavailable. catalog: true adds what may be linked - the dishes (no variants, no modifiers) '
            + 'and the sections - to pick ids from.',
        mode: 'protected',
        schema: {
            type: 'object',
            properties: {
                catalog: { type: 'boolean', description: 'Add the dishes and sections that may be linked.', example: false },
            },
        },
        handler: async ({ catalog }: { catalog?: boolean }) => overview(Boolean(catalog)),
    });

    mcp.registerTool({
        name: 'recommendations-set',
        group: 'recommendations',
        description:
            'Writes one kind of the cart\'s recommendations, each list whole (an empty list clears): kind "common" - dishes, the '
            + 'common set in this order; kind "group" - id of a section, dishes it recommends and/or groups (sections linked, '
            + 'the link works both ways), a list not given is left as it is; kind "dish" - id of a dish, dishes it recommends '
            + 'and/or groups (sections linked to the dish), a list not given is left as it is. '
            + 'Dishes are ids of dishes that are neither variants nor modifiers (a variant is recommended by its box). '
            + 'Answers the whole picture as recommendations-get.',
        mode: 'protected',
        schema: {
            type: 'object',
            properties: {
                kind: { type: 'string', enum: ['common', 'group', 'dish'], description: 'Which links.', example: 'group' },
                id: { type: 'string', description: 'The section (kind "group") or the dish (kind "dish").', example: 'abc123' },
                dishes: { type: 'array', items: { type: 'string' }, description: 'Dish ids.', example: ['def456'] },
                groups: { type: 'array', items: { type: 'string' }, description: 'Section ids linked to the section (kind "group") or dish (kind "dish").', example: ['ghi789'] },
            },
            required: ['kind'],
        },
        handler: async (params: { kind: string; id?: string; dishes?: string[]; groups?: string[] }) => {
            await saveRecommendationLinks(params);
            return overview(false);
        },
    });
}
