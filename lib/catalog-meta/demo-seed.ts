import { CatalogMetaConfig, CatalogMetaStyle, CatalogMetaType, CatalogMetaValueType } from "../../models/CatalogMeta";

interface MetaSeed {
  id: string;
  parent?: string | null;
  type: CatalogMetaType;
  valueType?: CatalogMetaValueType;
  code: string;
  name: string;
  unit?: string | null;
  style?: CatalogMetaStyle | null;
  config?: CatalogMetaConfig | null;
  sortOrder?: number;
}

interface DishSeed {
  id: string;
  group: string;
  slug: string;
  name: string;
  price: number;
  weight?: number | null;
  energyAmount?: number | null;
  proteinAmount?: number | null;
  fatAmount?: number | null;
  carbohydrateAmount?: number | null;
  description?: string;
}

/**
 * Waterline-only demo seeder for `CatalogMeta` + `DishMeta` (works identically on `sails-disk`
 * without Docker and on PostgreSQL). Seeds 3 heterogeneous categories: Yandex.Market Monitors &
 * Watches plus Yandex.Lavka / Home Pizza Food.
 */
export async function seedCatalogMetaDemo(): Promise<{ groups: number; dishes: number; meta: number; links: number }> {
  // Clean previous demo rows if re-running on an existing disk DB
  await DishMeta.destroy!({});
  await CatalogMeta.destroy!({});
  await Dish.destroy!({});
  await Group.destroy!({});

  // Ensure at least one City + Place so storefront menuContext resolves cleanly
  let city = (await City.find!({ limit: 1 }))[0];
  if (!city) {
    city = await City.create!({
      id: "city-demo",
      name: "Демо-город",
      slug: "demo-city",
      enable: true,
    } as any).fetch();
  }
  let place = (await Place.find!({ limit: 1 }))[0];
  if (!place) {
    place = await Place.create!({
      id: "place-demo",
      title: "Центральный склад / кухня",
      address: "ул. Демонстрационная, 1",
      city: city.id,
      enable: true,
      isCookingPoint: true,
      isPickupPoint: true,
      isDeliveryPoint: true,
    } as any).fetch();
  }

  const groups = [
    { id: "g-monitors", slug: "monitors", name: "Мониторы", sortOrder: 1 },
    { id: "g-watches", slug: "watches", name: "Часы", sortOrder: 2 },
    { id: "g-food", slug: "food", name: "Пиццы и роллы", sortOrder: 3 },
  ];
  for (const g of groups) {
    await Group.create!({
      id: g.id,
      slug: g.slug,
      name: g.name,
      sortOrder: g.sortOrder,
      enable: true,
      visible: true,
      isDeleted: false,
      modifier: false,
    } as any).fetch();
  }

  const meta: MetaSeed[] = [
    // Badges root (separated by rootCode === "badges", never leaks into Group.filters)
    { id: "cm-badges", parent: null, type: "facet", valueType: "flag", code: "badges", name: "Бейджи", sortOrder: 1000, config: { role: "badge" } },
    { id: "cm-b-hit", parent: "cm-badges", type: "value", code: "hit", name: "Хит", sortOrder: 1, style: { background: "#F59E0B", color: "#111111" } },
    { id: "cm-b-new", parent: "cm-badges", type: "value", code: "new", name: "Новинка", sortOrder: 2, style: { background: "#10B981", color: "#FFFFFF" } },
    { id: "cm-b-sale", parent: "cm-badges", type: "value", code: "sale", name: "Скидка", sortOrder: 3, style: { background: "#EF4444", color: "#FFFFFF" } },

    // Global built-in sourceField facet
    { id: "cm-price", parent: null, type: "facet", valueType: "number", code: "price", name: "Цена", unit: "₽", sortOrder: 1, config: { sourceField: "price" } },

    // --- MONITORS (Yandex.Market) ---
    { id: "cm-res", parent: null, type: "facet", code: "resolution", name: "Разрешение", sortOrder: 10, config: { matchMode: "or" } },
    { id: "cm-res-4k", parent: "cm-res", type: "value", code: "4k", name: "4K UHD (3840x2160)", sortOrder: 1 },
    { id: "cm-res-2k", parent: "cm-res", type: "value", code: "2k", name: "2K QHD (2560x1440)", sortOrder: 2 },
    { id: "cm-res-fhd", parent: "cm-res", type: "value", code: "fhd", name: "Full HD (1920x1080)", sortOrder: 3 },

    { id: "cm-mat", parent: null, type: "facet", code: "matrix", name: "Тип матрицы", sortOrder: 11, config: { matchMode: "or" } },
    { id: "cm-mat-ips", parent: "cm-mat", type: "value", code: "ips", name: "IPS", sortOrder: 1 },
    { id: "cm-mat-va", parent: "cm-mat", type: "value", code: "va", name: "VA", sortOrder: 2 },
    { id: "cm-mat-oled", parent: "cm-mat", type: "value", code: "oled", name: "OLED", sortOrder: 3 },

    { id: "cm-diag", parent: null, type: "facet", valueType: "number", code: "diagonal", name: "Диагональ", unit: "″", sortOrder: 12 },
    { id: "cm-hz", parent: null, type: "facet", valueType: "number", code: "refresh_rate", name: "Частота обновления", unit: "Гц", sortOrder: 13 },
    { id: "cm-curved", parent: null, type: "facet", valueType: "flag", code: "curved", name: "Изогнутый экран", sortOrder: 14 },

    { id: "cm-ports", parent: null, type: "facet", code: "ports", name: "Разъёмы", sortOrder: 15, config: { matchMode: "and" } },
    { id: "cm-p-hdmi", parent: "cm-ports", type: "value", code: "hdmi", name: "HDMI", sortOrder: 1 },
    { id: "cm-p-dp", parent: "cm-ports", type: "value", code: "dp", name: "DisplayPort", sortOrder: 2 },
    { id: "cm-p-usbc", parent: "cm-ports", type: "value", code: "usbc", name: "USB-C", sortOrder: 3 },

    // --- WATCHES (Yandex.Market) ---
    { id: "cm-mech", parent: null, type: "facet", code: "mechanism", name: "Тип механизма", sortOrder: 20, config: { matchMode: "or" } },
    { id: "cm-m-analog", parent: "cm-mech", type: "value", code: "analog", name: "Стрелочные", sortOrder: 1 },
    { id: "cm-m-digital", parent: "cm-mech", type: "value", code: "digital", name: "Электронные", sortOrder: 2 },
    { id: "cm-m-hybrid", parent: "cm-mech", type: "value", code: "hybrid", name: "Гибридные", sortOrder: 3 },

    { id: "cm-strap", parent: null, type: "facet", code: "strap", name: "Ремешок", sortOrder: 21, config: { matchMode: "or" } },
    { id: "cm-s-steel", parent: "cm-strap", type: "value", code: "steel", name: "Сталь", sortOrder: 1 },
    { id: "cm-s-leather", parent: "cm-strap", type: "value", code: "leather", name: "Кожа", sortOrder: 2 },
    { id: "cm-s-silicone", parent: "cm-strap", type: "value", code: "silicone", name: "Силикон", sortOrder: 3 },

    { id: "cm-wp", parent: null, type: "facet", valueType: "flag", code: "waterproof", name: "Водозащита", sortOrder: 22 },
    { id: "cm-diam", parent: null, type: "facet", valueType: "number", code: "case_diameter", name: "Диаметр корпуса", unit: "мм", sortOrder: 23 },

    // --- FOOD: PIZZAS & ROLLS (Yandex.Lavka / Home Pizza) ---
    { id: "cm-fill", parent: null, type: "facet", code: "filling", name: "Начинка", sortOrder: 30, config: { matchMode: "or" } },
    { id: "cm-f-meat", parent: "cm-fill", type: "value", code: "meat", name: "Мясные", sortOrder: 1 },
    { id: "cm-f-poultry", parent: "cm-f-meat", type: "value", code: "poultry", name: "Птица", sortOrder: 1 },
    { id: "cm-f-sausage", parent: "cm-f-meat", type: "value", code: "sausage", name: "Колбаса", sortOrder: 2 },
    { id: "cm-f-beef", parent: "cm-f-meat", type: "value", code: "beef", name: "Говядина", sortOrder: 3 },
    { id: "cm-f-fish", parent: "cm-fill", type: "value", code: "fish", name: "С рыбой", sortOrder: 2 },
    { id: "cm-f-salmon", parent: "cm-f-fish", type: "value", code: "salmon", name: "Лосось", sortOrder: 1 },
    { id: "cm-f-eel", parent: "cm-f-fish", type: "value", code: "eel", name: "Угорь", sortOrder: 2 },
    { id: "cm-f-veg", parent: "cm-fill", type: "value", code: "veg", name: "Вегетарианские", sortOrder: 3 },

    { id: "cm-excl", parent: null, type: "facet", code: "exclusions", name: "Без ингредиентов", sortOrder: 31, config: { matchMode: "and" } },
    { id: "cm-e-onion", parent: "cm-excl", type: "value", code: "no-onion", name: "Без лука", sortOrder: 1 },
    { id: "cm-e-avocado", parent: "cm-excl", type: "value", code: "no-avocado", name: "Без авокадо", sortOrder: 2 },

    { id: "cm-spicy", parent: null, type: "facet", valueType: "flag", code: "spicy", name: "Острое", sortOrder: 32 },
    { id: "cm-pcs", parent: null, type: "facet", code: "pieces", name: "Штук в порции", sortOrder: 33, config: { matchMode: "or" } },
    { id: "cm-p-8", parent: "cm-pcs", type: "value", code: "8pcs", name: "8 шт", sortOrder: 1 },
    { id: "cm-p-16", parent: "cm-pcs", type: "value", code: "16pcs", name: "16 шт", sortOrder: 2 },
    { id: "cm-p-24", parent: "cm-pcs", type: "value", code: "24pcs", name: "24 шт", sortOrder: 3 },

    // Food-only KBJU sourceField facets (never appear in Monitors or Watches)
    { id: "cm-kcal", parent: null, type: "facet", valueType: "number", code: "calories", name: "Калорийность", unit: "ккал", sortOrder: 34, config: { sourceField: "energyAmount", groupIds: ["g-food"], groupSlugs: ["food", "piccy-i-rolly"] } },
    { id: "cm-prot", parent: null, type: "facet", valueType: "number", code: "protein", name: "Белки", unit: "г", sortOrder: 35, config: { sourceField: "proteinAmount", groupIds: ["g-food"], groupSlugs: ["food", "piccy-i-rolly"] } },
  ];

  // Create in order so every `parent` already exists for `assertNode`
  for (const m of meta) {
    await CatalogMeta.create!({
      id: m.id,
      parent: m.parent ?? null,
      type: m.type,
      valueType: m.valueType ?? "flag",
      code: m.code,
      name: m.name,
      unit: m.unit ?? null,
      style: m.style ?? null,
      config: m.config ?? null,
      sortOrder: m.sortOrder ?? 0,
      visible: true,
    } as any).fetch();
  }

  const dishes: DishSeed[] = [
    // Monitors (10)
    { id: "mon-1", group: "g-monitors", slug: "lg-27gn950", name: "LG UltraGear 27GN950", price: 62000, description: "Игровой 4K IPS-монитор 144 Гц с откликом 1 мс." },
    { id: "mon-2", group: "g-monitors", slug: "asus-pa279cv", name: "ASUS ProArt PA279CV", price: 48000, description: "Профессиональный 4K монитор с USB-C Power Delivery 65 Вт." },
    { id: "mon-3", group: "g-monitors", slug: "dell-u3223qe", name: "Dell UltraSharp U3223QE", price: 89000, description: "31.5″ 4K IPS Black с USB-C хабом 90 Вт." },
    { id: "mon-4", group: "g-monitors", slug: "samsung-g7-32", name: "Samsung Odyssey G7 32", price: 54000, description: "Изогнутый 1000R игровой монитор 2K 240 Гц." },
    { id: "mon-5", group: "g-monitors", slug: "alienware-aw3423dwf", name: "Alienware AW3423DWF", price: 95000, description: "Ультраширокий изогнутый QD-OLED 34″ 165 Гц." },
    { id: "mon-6", group: "g-monitors", slug: "lg-27gp850", name: "LG UltraGear 27GP850", price: 36000, description: "Быстрый Nano IPS 2K 165 Гц для игр и работы." },
    { id: "mon-7", group: "g-monitors", slug: "aoc-24g2sp", name: "AOC 24G2SP", price: 18500, description: "Компактный игровой Full HD IPS 165 Гц." },
    { id: "mon-8", group: "g-monitors", slug: "msi-mag342cqr", name: "MSI Optix MAG342CQR", price: 41000, description: "Изогнутый 34″ 2K VA-монитор 144 Гц." },
    { id: "mon-9", group: "g-monitors", slug: "asus-pg32ucdm", name: "ASUS ROG Swift PG32UCDM", price: 139000, description: "Флагманский 4K OLED 240 Гц с USB-C." },
    { id: "mon-10", group: "g-monitors", slug: "benq-gw2480", name: "BenQ GW2480", price: 12900, description: "Офисный Full HD IPS с защитой глаз." },

    // Watches (6)
    { id: "wat-1", group: "g-watches", slug: "tissot-prx", name: "Tissot PRX Powermatic 80", price: 72000, description: "Швейцарская механика в стальном корпусе, 10 ATM." },
    { id: "wat-2", group: "g-watches", slug: "casio-ga2100", name: "Casio G-Shock GA-2100", price: 14500, description: "Ударопрочные гибридные часы с водозащитой 20 ATM." },
    { id: "wat-3", group: "g-watches", slug: "apple-watch-ultra-2", name: "Apple Watch Ultra 2", price: 85000, description: "Титановые смарт-часы с ярким экраном и защитой для дайвинга." },
    { id: "wat-4", group: "g-watches", slug: "seiko-5", name: "Seiko 5 Sports", price: 32000, description: "Японская классика с автоподзаводом, 10 ATM." },
    { id: "wat-5", group: "g-watches", slug: "garmin-fenix-7", name: "Garmin Fenix 7", price: 68000, description: "Спортивные GPS-часы с автономностью до 18 дней." },
    { id: "wat-6", group: "g-watches", slug: "orient-bambino", name: "Orient Bambino", price: 24000, description: "Классические стрелочные часы с кожаным ремешком." },

    // Food (8)
    { id: "food-1", group: "g-food", slug: "home-mix", name: "Хоум Микс", price: 879, weight: 589, energyAmount: 295, proteinAmount: 14, description: "Пицца с курицей, пепперони и ветчиной (два мясных тега в дереве)." },
    { id: "food-2", group: "g-food", slug: "double-pepperoni", name: "Двойная Пепперони", price: 519, weight: 420, energyAmount: 310, proteinAmount: 13, description: "Острая классика с двойной порцией колбасы пепперони." },
    { id: "food-3", group: "g-food", slug: "margarita", name: "Маргарита", price: 435, weight: 390, energyAmount: 235, proteinAmount: 9, description: "Томатный соус, моцарелла и базилик." },
    { id: "food-4", group: "g-food", slug: "beef-bbq", name: "Говядина BBQ", price: 749, weight: 510, energyAmount: 280, proteinAmount: 16, description: "Сочная говядина, красный лук и соус барбекю." },
    { id: "food-5", group: "g-food", slug: "philadelphia", name: "Филадельфия", price: 560, weight: 260, energyAmount: 215, proteinAmount: 11, description: "Классический ролл с лососем и сливочным сыром (8 шт)." },
    { id: "food-6", group: "g-food", slug: "dragon-eel", name: "Дракон с угрём", price: 620, weight: 270, energyAmount: 245, proteinAmount: 10, description: "Ролл с копчёным угрём, авокадо и соусом унаги (8 шт)." },
    { id: "food-7", group: "g-food", slug: "set-shinobi", name: "Сет Шиноби", price: 1249, weight: 781, energyAmount: 240, proteinAmount: 12, description: "Большой сет с лососем и угрём (24 шт — два рыбных тега в дереве)." },
    { id: "food-8", group: "g-food", slug: "tom-yum-roll", name: "Том Ям ролл", price: 490, weight: 250, energyAmount: 198, proteinAmount: 12, description: "Острый ролл с лососем и соусом том ям (8 шт)." },
  ];

  for (let i = 0; i < dishes.length; i++) {
    const d = dishes[i];
    await Dish.create!({
      id: d.id,
      slug: d.slug,
      name: d.name,
      description: d.description ?? "",
      price: d.price,
      weight: d.weight ?? undefined,
      energyAmount: d.energyAmount ?? undefined,
      proteinAmount: d.proteinAmount ?? undefined,
      parentGroup: d.group,
      parentId: null,
      sortOrder: i + 1,
      enable: true,
      visible: true,
      isDeleted: false,
      modifier: false,
    } as any).fetch();
  }

  const dm: Array<[string, string, number?]> = [
    // Monitors
    ["mon-1", "cm-res-4k"], ["mon-1", "cm-mat-ips"], ["mon-1", "cm-diag", 27], ["mon-1", "cm-hz", 144], ["mon-1", "cm-p-hdmi"], ["mon-1", "cm-p-dp"], ["mon-1", "cm-b-hit"],
    ["mon-2", "cm-res-4k"], ["mon-2", "cm-mat-ips"], ["mon-2", "cm-diag", 27], ["mon-2", "cm-hz", 60], ["mon-2", "cm-p-hdmi"], ["mon-2", "cm-p-dp"], ["mon-2", "cm-p-usbc"],
    ["mon-3", "cm-res-4k"], ["mon-3", "cm-mat-ips"], ["mon-3", "cm-diag", 31.5], ["mon-3", "cm-hz", 60], ["mon-3", "cm-p-hdmi"], ["mon-3", "cm-p-dp"], ["mon-3", "cm-p-usbc"], ["mon-3", "cm-b-hit"],
    ["mon-4", "cm-res-2k"], ["mon-4", "cm-mat-va"], ["mon-4", "cm-diag", 32], ["mon-4", "cm-hz", 240], ["mon-4", "cm-curved"], ["mon-4", "cm-p-hdmi"], ["mon-4", "cm-p-dp"], ["mon-4", "cm-b-sale"],
    ["mon-5", "cm-res-2k"], ["mon-5", "cm-mat-oled"], ["mon-5", "cm-diag", 34], ["mon-5", "cm-hz", 165], ["mon-5", "cm-curved"], ["mon-5", "cm-p-hdmi"], ["mon-5", "cm-p-dp"], ["mon-5", "cm-b-new"],
    ["mon-6", "cm-res-2k"], ["mon-6", "cm-mat-ips"], ["mon-6", "cm-diag", 27], ["mon-6", "cm-hz", 165], ["mon-6", "cm-p-hdmi"], ["mon-6", "cm-p-dp"],
    ["mon-7", "cm-res-fhd"], ["mon-7", "cm-mat-ips"], ["mon-7", "cm-diag", 23.8], ["mon-7", "cm-hz", 165], ["mon-7", "cm-p-hdmi"], ["mon-7", "cm-p-dp"],
    ["mon-8", "cm-res-2k"], ["mon-8", "cm-mat-va"], ["mon-8", "cm-diag", 34], ["mon-8", "cm-hz", 144], ["mon-8", "cm-curved"], ["mon-8", "cm-p-hdmi"], ["mon-8", "cm-p-dp"],
    ["mon-9", "cm-res-4k"], ["mon-9", "cm-mat-oled"], ["mon-9", "cm-diag", 32], ["mon-9", "cm-hz", 240], ["mon-9", "cm-p-hdmi"], ["mon-9", "cm-p-dp"], ["mon-9", "cm-p-usbc"], ["mon-9", "cm-b-new"], ["mon-9", "cm-b-hit"],
    ["mon-10", "cm-res-fhd"], ["mon-10", "cm-mat-ips"], ["mon-10", "cm-diag", 23.8], ["mon-10", "cm-hz", 60], ["mon-10", "cm-p-hdmi"],

    // Watches
    ["wat-1", "cm-m-analog"], ["wat-1", "cm-s-steel"], ["wat-1", "cm-wp"], ["wat-1", "cm-diam", 40], ["wat-1", "cm-b-hit"],
    ["wat-2", "cm-m-hybrid"], ["wat-2", "cm-s-silicone"], ["wat-2", "cm-wp"], ["wat-2", "cm-diam", 45], ["wat-2", "cm-b-sale"],
    ["wat-3", "cm-m-digital"], ["wat-3", "cm-s-silicone"], ["wat-3", "cm-wp"], ["wat-3", "cm-diam", 49], ["wat-3", "cm-b-new"],
    ["wat-4", "cm-m-analog"], ["wat-4", "cm-s-steel"], ["wat-4", "cm-wp"], ["wat-4", "cm-diam", 42],
    ["wat-5", "cm-m-digital"], ["wat-5", "cm-s-silicone"], ["wat-5", "cm-wp"], ["wat-5", "cm-diam", 47],
    ["wat-6", "cm-m-analog"], ["wat-6", "cm-s-leather"], ["wat-6", "cm-diam", 40.5],

    // Food
    ["food-1", "cm-f-poultry"], ["food-1", "cm-f-sausage"], ["food-1", "cm-e-avocado"], ["food-1", "cm-b-hit"], ["food-1", "cm-b-new"],
    ["food-2", "cm-f-sausage"], ["food-2", "cm-spicy"], ["food-2", "cm-e-onion"], ["food-2", "cm-e-avocado"],
    ["food-3", "cm-f-veg"], ["food-3", "cm-e-onion"], ["food-3", "cm-e-avocado"],
    ["food-4", "cm-f-beef"], ["food-4", "cm-e-avocado"], ["food-4", "cm-b-new"],
    ["food-5", "cm-f-salmon"], ["food-5", "cm-p-8"], ["food-5", "cm-e-onion"], ["food-5", "cm-b-hit"],
    ["food-6", "cm-f-eel"], ["food-6", "cm-p-8"], ["food-6", "cm-e-onion"],
    ["food-7", "cm-f-salmon"], ["food-7", "cm-f-eel"], ["food-7", "cm-p-24"], ["food-7", "cm-b-new"],
    ["food-8", "cm-f-salmon"], ["food-8", "cm-spicy"], ["food-8", "cm-p-8"], ["food-8", "cm-e-onion"], ["food-8", "cm-e-avocado"],
  ];

  for (const [dishId, metaId, numValue] of dm) {
    await DishMeta.create!({
      dish: dishId,
      meta: metaId,
      numValue: numValue ?? null,
      source: "manual",
    } as any).fetch();
  }

  return { groups: groups.length, dishes: dishes.length, meta: meta.length, links: dm.length };
}
