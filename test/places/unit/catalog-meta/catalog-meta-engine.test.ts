import { expect } from "chai";
import {
  buildMetaIndex,
  computeGroupFilters,
  mapDishMetaItems,
  runCatalogSearch,
} from "../../../../lib/catalog-meta/engine";
import { CatalogMetaRecord } from "../../../../models/CatalogMeta";
import { DishMetaRecord } from "../../../../models/DishMeta";
import { DishRecord } from "../../../../models/Dish";

function node(partial: Partial<CatalogMetaRecord> & Pick<CatalogMetaRecord, "id" | "type" | "name">): CatalogMetaRecord {
  return {
    parent: null,
    valueType: "flag",
    code: null,
    rmsId: null,
    title: null,
    names: [],
    unit: null,
    style: null,
    config: null,
    sortOrder: 0,
    visible: true,
    external: null,
    ...partial,
  } as CatalogMetaRecord;
}

function dish(partial: Partial<DishRecord> & { id: string; name: string; price: number }): DishRecord {
  return {
    sortOrder: 0,
    enable: true,
    isDeleted: false,
    modifier: false,
    parentId: null,
    description: "",
    weight: null,
    energyAmount: null,
    proteinAmount: null,
    fatAmount: null,
    carbohydrateAmount: null,
    customData: {},
    ...partial,
  } as unknown as DishRecord;
}

function link(dishId: string, metaId: string, extra: Partial<DishMetaRecord> = {}): DishMetaRecord {
  return {
    dish: dishId,
    meta: metaId,
    numValue: null,
    textValue: null,
    source: "manual",
    ...extra,
  } as DishMetaRecord;
}

/**
 * Realistic 3-category mock dataset (Yandex.Market Monitors + Watches, Yandex.Lavka / HP Food)
 * stored in one flat `CatalogMeta` + `DishMeta` graph.
 */
function buildMockCatalog() {
  const nodes: CatalogMetaRecord[] = [
    // System roots
    node({ id: "root-badges", type: "facet", code: "badges", name: "Бейджи", sortOrder: 1000, config: { role: "badge" } }),
    node({ id: "badge-hit", parent: "root-badges", type: "value", code: "hit", name: "Хит", style: { background: "#F59E0B", color: "#111" }, sortOrder: 1 }),
    node({ id: "badge-new", parent: "root-badges", type: "value", code: "new", name: "Новинка", style: { background: "#10B981", color: "#FFF" }, sortOrder: 2 }),
    node({ id: "badge-sale", parent: "root-badges", type: "value", code: "sale", name: "Скидка", style: { background: "#EF4444", color: "#FFF" }, sortOrder: 3 }),

    // Global built-in sourceField facet (applies to every group)
    node({ id: "f-price", type: "facet", valueType: "number", code: "price", name: "Цена", unit: "₽", sortOrder: 1, config: { sourceField: "price" } }),

    // --- MONITORS (Yandex.Market) ---
    node({ id: "f-resolution", type: "facet", code: "resolution", name: "Разрешение", sortOrder: 10, config: { matchMode: "or" } }),
    node({ id: "v-4k", parent: "f-resolution", type: "value", code: "4k", name: "4K UHD (3840x2160)", sortOrder: 1 }),
    node({ id: "v-2k", parent: "f-resolution", type: "value", code: "2k", name: "2K QHD (2560x1440)", sortOrder: 2 }),
    node({ id: "v-fhd", parent: "f-resolution", type: "value", code: "fhd", name: "Full HD (1920x1080)", sortOrder: 3 }),

    node({ id: "f-matrix", type: "facet", code: "matrix", name: "Тип матрицы", sortOrder: 11, config: { matchMode: "or" } }),
    node({ id: "v-ips", parent: "f-matrix", type: "value", code: "ips", name: "IPS", sortOrder: 1 }),
    node({ id: "v-va", parent: "f-matrix", type: "value", code: "va", name: "VA", sortOrder: 2 }),
    node({ id: "v-oled", parent: "f-matrix", type: "value", code: "oled", name: "OLED", sortOrder: 3 }),

    node({ id: "f-diagonal", type: "facet", valueType: "number", code: "diagonal", name: "Диагональ", unit: "″", sortOrder: 12 }),
    node({ id: "f-refresh", type: "facet", valueType: "number", code: "refresh_rate", name: "Частота обновления", unit: "Гц", sortOrder: 13 }),
    node({ id: "f-curved", type: "facet", valueType: "flag", code: "curved", name: "Изогнутый экран", sortOrder: 14 }),

    node({ id: "f-ports", type: "facet", code: "ports", name: "Разъёмы", sortOrder: 15, config: { matchMode: "and" } }),
    node({ id: "v-hdmi", parent: "f-ports", type: "value", code: "hdmi", name: "HDMI", sortOrder: 1 }),
    node({ id: "v-dp", parent: "f-ports", type: "value", code: "dp", name: "DisplayPort", sortOrder: 2 }),
    node({ id: "v-usbc", parent: "f-ports", type: "value", code: "usbc", name: "USB-C", sortOrder: 3 }),

    // --- WATCHES (Yandex.Market) ---
    node({ id: "f-mechanism", type: "facet", code: "mechanism", name: "Тип механизма", sortOrder: 20, config: { matchMode: "or" } }),
    node({ id: "v-analog", parent: "f-mechanism", type: "value", code: "analog", name: "Стрелочные", sortOrder: 1 }),
    node({ id: "v-digital", parent: "f-mechanism", type: "value", code: "digital", name: "Электронные", sortOrder: 2 }),
    node({ id: "v-hybrid", parent: "f-mechanism", type: "value", code: "hybrid", name: "Гибридные", sortOrder: 3 }),

    node({ id: "f-strap", type: "facet", code: "strap", name: "Ремешок", sortOrder: 21, config: { matchMode: "or" } }),
    node({ id: "v-steel", parent: "f-strap", type: "value", code: "steel", name: "Сталь", sortOrder: 1 }),
    node({ id: "v-leather", parent: "f-strap", type: "value", code: "leather", name: "Кожа", sortOrder: 2 }),
    node({ id: "v-silicone", parent: "f-strap", type: "value", code: "silicone", name: "Силикон", sortOrder: 3 }),

    node({ id: "f-waterproof", type: "facet", valueType: "flag", code: "waterproof", name: "Водозащита", sortOrder: 22 }),
    node({ id: "f-diameter", type: "facet", valueType: "number", code: "case_diameter", name: "Диаметр корпуса", unit: "мм", sortOrder: 23 }),

    // --- FOOD: PIZZAS & ROLLS (Yandex.Lavka / Home Pizza) ---
    node({ id: "f-filling", type: "facet", code: "filling", name: "Начинка", sortOrder: 30, config: { matchMode: "or" } }),
    node({ id: "v-meat", parent: "f-filling", type: "value", code: "meat", name: "Мясные", sortOrder: 1 }),
    node({ id: "v-poultry", parent: "v-meat", type: "value", code: "poultry", name: "Птица", sortOrder: 1 }),
    node({ id: "v-sausage", parent: "v-meat", type: "value", code: "sausage", name: "Колбаса", sortOrder: 2 }),
    node({ id: "v-fish", parent: "f-filling", type: "value", code: "fish", name: "С рыбой", sortOrder: 2 }),
    node({ id: "v-salmon", parent: "v-fish", type: "value", code: "salmon", name: "Лосось", sortOrder: 1 }),
    node({ id: "v-veg", parent: "f-filling", type: "value", code: "veg", name: "Вегетарианские", sortOrder: 3 }),

    node({ id: "f-exclusions", type: "facet", code: "exclusions", name: "Без ингредиентов", sortOrder: 31, config: { matchMode: "and" } }),
    node({ id: "v-no-onion", parent: "f-exclusions", type: "value", code: "no-onion", name: "Без лука", sortOrder: 1 }),
    node({ id: "v-no-avocado", parent: "f-exclusions", type: "value", code: "no-avocado", name: "Без авокадо", sortOrder: 2 }),

    node({ id: "f-spicy", type: "facet", valueType: "flag", code: "spicy", name: "Острое", sortOrder: 32 }),
    node({ id: "f-pieces", type: "facet", code: "pieces", name: "Штук в порции", sortOrder: 33, config: { matchMode: "or" } }),
    node({ id: "v-8pcs", parent: "f-pieces", type: "value", code: "8pcs", name: "8 шт", sortOrder: 1 }),
    node({ id: "v-24pcs", parent: "f-pieces", type: "value", code: "24pcs", name: "24 шт", sortOrder: 2 }),

    // Food-scoped sourceField facets (KBJU) — MUST NOT appear on Monitors or Watches
    node({
      id: "f-kcal",
      type: "facet",
      valueType: "number",
      code: "calories",
      name: "Калорийность",
      unit: "ккал",
      sortOrder: 34,
      config: { sourceField: "energyAmount", groupSlugs: ["food"] },
    }),
    node({
      id: "f-protein",
      type: "facet",
      valueType: "number",
      code: "protein",
      name: "Белки",
      unit: "г",
      sortOrder: 35,
      config: { sourceField: "proteinAmount", groupSlugs: ["food"] },
    }),
  ];

  const monitors = [
    dish({ id: "m1", name: "LG UltraGear 27GN950", price: 62000 }),
    dish({ id: "m2", name: "ASUS ProArt PA279CV", price: 48000 }),
    dish({ id: "m3", name: "Samsung Odyssey G7 32", price: 54000 }),
    dish({ id: "m4", name: "Alienware AW3423DWF", price: 95000 }),
    dish({ id: "m5", name: "AOC 24G2SP", price: 18500 }),
    dish({ id: "m6", name: "Dell UltraSharp U3223QE", price: 89000 }),
  ];

  const watches = [
    dish({ id: "w1", name: "Tissot PRX Powermatic 80", price: 72000 }),
    dish({ id: "w2", name: "Casio G-Shock GA-2100", price: 14500 }),
    dish({ id: "w3", name: "Apple Watch Ultra 2", price: 85000 }),
    dish({ id: "w4", name: "Seiko 5 Sports", price: 32000 }),
  ];

  const food = [
    dish({ id: "d1", name: "Хоум Микс", price: 879, weight: 589, energyAmount: 295, proteinAmount: 14 }),
    dish({ id: "d2", name: "Двойная Пепперони", price: 519, weight: 420, energyAmount: 310, proteinAmount: 13 }),
    dish({ id: "d3", name: "Маргарита", price: 435, weight: 390, energyAmount: 235, proteinAmount: 9 }),
    dish({ id: "d4", name: "Филадельфия", price: 560, weight: 260, energyAmount: 215, proteinAmount: 11 }),
    dish({ id: "d5", name: "Сет Шиноби", price: 1249, weight: 781, energyAmount: 240, proteinAmount: 12 }),
  ];

  const links: DishMetaRecord[] = [
    // Monitors
    link("m1", "v-4k"), link("m1", "v-ips"), link("m1", "f-diagonal", { numValue: 27 }), link("m1", "f-refresh", { numValue: 144 }), link("m1", "v-hdmi"), link("m1", "v-dp"), link("m1", "badge-hit"),
    link("m2", "v-4k"), link("m2", "v-ips"), link("m2", "f-diagonal", { numValue: 27 }), link("m2", "f-refresh", { numValue: 60 }), link("m2", "v-hdmi"), link("m2", "v-dp"), link("m2", "v-usbc"),
    link("m3", "v-2k"), link("m3", "v-va"), link("m3", "f-diagonal", { numValue: 32 }), link("m3", "f-refresh", { numValue: 240 }), link("m3", "f-curved"), link("m3", "v-hdmi"), link("m3", "v-dp"), link("m3", "badge-sale"),
    link("m4", "v-2k"), link("m4", "v-oled"), link("m4", "f-diagonal", { numValue: 34 }), link("m4", "f-refresh", { numValue: 165 }), link("m4", "f-curved"), link("m4", "v-hdmi"), link("m4", "v-dp"), link("m4", "badge-new"),
    link("m5", "v-fhd"), link("m5", "v-ips"), link("m5", "f-diagonal", { numValue: 23.8 }), link("m5", "f-refresh", { numValue: 165 }), link("m5", "v-hdmi"), link("m5", "v-dp"),
    link("m6", "v-4k"), link("m6", "v-ips"), link("m6", "f-diagonal", { numValue: 31.5 }), link("m6", "f-refresh", { numValue: 60 }), link("m6", "v-hdmi"), link("m6", "v-dp"), link("m6", "v-usbc"), link("m6", "badge-hit"),

    // Watches
    link("w1", "v-analog"), link("w1", "v-steel"), link("w1", "f-waterproof"), link("w1", "f-diameter", { numValue: 40 }), link("w1", "badge-hit"),
    link("w2", "v-hybrid"), link("w2", "v-silicone"), link("w2", "f-waterproof"), link("w2", "f-diameter", { numValue: 45 }),
    link("w3", "v-digital"), link("w3", "v-silicone"), link("w3", "f-waterproof"), link("w3", "f-diameter", { numValue: 49 }), link("w3", "badge-new"),
    link("w4", "v-analog"), link("w4", "v-leather"), link("w4", "f-diameter", { numValue: 42 }),

    // Food (d1 has BOTH poultry AND sausage under meat -> tests TREE no double counting!)
    link("d1", "v-poultry"), link("d1", "v-sausage"), link("d1", "v-no-avocado"), link("d1", "badge-hit"),
    link("d2", "v-sausage"), link("d2", "f-spicy"), link("d2", "v-no-onion"), link("d2", "v-no-avocado"),
    link("d3", "v-veg"), link("d3", "v-no-onion"), link("d3", "v-no-avocado"),
    link("d4", "v-salmon"), link("d4", "v-8pcs"), link("d4", "v-no-onion"), link("d4", "badge-hit"),
    link("d5", "v-salmon"), link("d5", "v-24pcs"), link("d5", "badge-new"),
  ];

  return { nodes, monitors, watches, food, links };
}

describe("CatalogMeta faceted engine (Yandex.Market + Yandex.Lavka mock)", () => {
  it("isolates facets per category and never leaks badges or food KBJU into monitors/watches", () => {
    const { nodes, monitors, watches, food, links } = buildMockCatalog();

    const monitorCodes = computeGroupFilters({ group: { id: "g-mon", slug: "monitors" }, dishes: monitors, nodes, links }).map((f) => f.code);
    const watchCodes = computeGroupFilters({ group: { id: "g-wat", slug: "watches" }, dishes: watches, nodes, links }).map((f) => f.code);
    const foodCodes = computeGroupFilters({ group: { id: "g-food", slug: "food" }, dishes: food, nodes, links }).map((f) => f.code);

    expect(monitorCodes).to.deep.equal(["price", "resolution", "matrix", "diagonal", "refresh_rate", "curved", "ports"]);
    expect(watchCodes).to.deep.equal(["price", "mechanism", "strap", "waterproof", "case_diameter"]);
    expect(foodCodes).to.deep.equal(["price", "filling", "exclusions", "spicy", "pieces", "calories", "protein"]);
  });

  it("handles Monitor ENUM/OR, disjunctive counts, ENUM/AND ports, BOOLEAN curved and RANGE diagonal", () => {
    const { nodes, monitors, links } = buildMockCatalog();

    // Select 4K (OR facet): 3 monitors match (m1, m2, m6).
    // Disjunctive check: 2K (2) and Full HD (1) keep selectable counts, while Matrix updates to IPS=3, VA=0, OLED=0!
    const res4k = runCatalogSearch({
      group: { id: "g-mon", slug: "monitors" },
      dishes: monitors,
      nodes,
      links,
      filters: [{ code: "resolution", optionIds: ["v-4k"] }],
    });
    expect(res4k.items.map((d) => d.id)).to.have.members(["m1", "m2", "m6"]);
    const resFacet = res4k.filters.find((f) => f.code === "resolution")!;
    expect(resFacet.options!.map((o) => [o.code, o.count])).to.deep.equal([["4k", 3], ["2k", 2], ["fhd", 1]]);
    const matrixFacet = res4k.filters.find((f) => f.code === "matrix")!;
    expect(matrixFacet.options!.map((o) => [o.code, o.count])).to.deep.equal([["ips", 3], ["va", 0], ["oled", 0]]);

    // Select 4K + ports AND (HDMI + USB-C) + diagonal >= 30″ -> only Dell U3223QE (m6)!
    const narrow = runCatalogSearch({
      group: { id: "g-mon", slug: "monitors" },
      dishes: monitors,
      nodes,
      links,
      filters: [
        { code: "resolution", optionIds: ["v-4k"] },
        { code: "ports", optionIds: ["v-hdmi", "v-usbc"] },
        { code: "diagonal", min: 30, max: 35 },
      ],
    });
    expect(narrow.items.map((d) => d.id)).to.deep.equal(["m6"]);

    // Curved = true + refresh >= 200 Hz -> Samsung Odyssey G7 (m3)
    const curvedFast = runCatalogSearch({
      group: { id: "g-mon", slug: "monitors" },
      dishes: monitors,
      nodes,
      links,
      filters: [
        { code: "curved", boolValue: true },
        { code: "refresh_rate", min: 200 },
      ],
    });
    expect(curvedFast.items.map((d) => d.id)).to.deep.equal(["m3"]);
  });

  it("handles Food TREE hierarchy without double counting, AND exclusions and sourceField KBJU ranges", () => {
    const { nodes, food, links } = buildMockCatalog();

    // Unfiltered counts: d1 has BOTH poultry & sausage under meat, d2 has sausage -> meat count MUST be 2, not 3!
    const foodFilters = computeGroupFilters({ group: { id: "g-food", slug: "food" }, dishes: food, nodes, links });
    const filling = foodFilters.find((f) => f.code === "filling")!;
    const counts = Object.fromEntries(filling.options!.map((o) => [o.code, o.count]));
    expect(counts.meat).to.equal(2);
    expect(counts.poultry).to.equal(1);
    expect(counts.sausage).to.equal(2);
    expect(counts.fish).to.equal(2);
    expect(counts.salmon).to.equal(2);

    // Selecting parent "meat" finds d1 (poultry+sausage) and d2 (sausage)
    const meatRes = runCatalogSearch({
      group: { id: "g-food", slug: "food" },
      dishes: food,
      nodes,
      links,
      filters: [{ code: "filling", optionIds: ["v-meat"] }],
    });
    expect(meatRes.items.map((d) => d.id)).to.have.members(["d1", "d2"]);

    // AND exclusions ("no-onion" AND "no-avocado") + calories <= 250 -> only Маргарита (d3)
    const exclKcal = runCatalogSearch({
      group: { id: "g-food", slug: "food" },
      dishes: food,
      nodes,
      links,
      filters: [
        { code: "exclusions", optionIds: ["v-no-onion", "v-no-avocado"] },
        { code: "calories", max: 250 },
      ],
    });
    expect(exclKcal.items.map((d) => d.id)).to.deep.equal(["d3"]);
  });

  it("exposes self-contained Dish.meta with badges separated by rootCode and numeric values", () => {
    const { nodes, links } = buildMockCatalog();
    const index = buildMetaIndex(nodes);
    const byDish = new Map<string, DishMetaRecord[]>();
    for (const l of links) {
      const list = byDish.get(String(l.dish)) ?? [];
      list.push(l);
      byDish.set(String(l.dish), list);
    }

    const m1Meta = mapDishMetaItems("m1", byDish, index);
    const badges = m1Meta.filter((m) => m.meta.rootCode === "badges");
    const diag = m1Meta.find((m) => m.meta.code === "diagonal");

    expect(badges.map((b) => b.meta.name)).to.deep.equal(["Хит"]);
    expect(badges[0].meta.style).to.deep.equal({ background: "#F59E0B", color: "#111" });
    expect(diag?.numValue).to.equal(27);
    expect(diag?.meta.unit).to.equal("″");
  });
});
