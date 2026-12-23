import { CreateUpdateConfig, FieldsModels, MediaManagerOptionsField } from "adminizer";

const hidden = () => ({ visible: false });

export class ProductConfig {
  static fields: FieldsModels = {
    name: {
      title: "Product name",
      tooltip: "Dish name displayed in the catalog and cart.",
    },
    price: {
      title: "Price",
      tooltip: "Base selling price of the dish.",
    },
    parentGroup: {
      title: "Parent group",
      tooltip: "Category or section this dish belongs to.",
    },
    enable: {
      title: "Enabled",
      tooltip: "Whether this dish is active and available for ordering.",
    },
    visible: {
      title: "Visible",
      tooltip: "Whether this dish is shown to customers in the menu.",
    },
    notForSale: {
      title: "Not for sale",
      tooltip: "When enabled, the dish cannot be ordered standalone (e.g. promo gift or modifier-only item).",
    },
    isDeleted: {
      title: "Deleted",
      tooltip: "Soft-deleted dish is hidden from the storefront and treated as removed.",
    },
    weight: {
      title: "Weight, g",
      tooltip: "Portion weight in grams (1000 = 1 kg).",
    },
    measureUnit: {
      title: "Measurement unit",
      tooltip: "Unit of measurement for the dish (g, ml, pcs, etc.).",
    },
    sortOrder: {
      title: "Sorting order",
      tooltip: "Display order of the dish inside its category.",
    },
    code: {
      title: "Code",
      tooltip: "Internal SKU or article code of the dish.",
    },
    type: {
      title: "Type",
      tooltip: "Product type: dish, service, product, or modifier.",
    },
    slug: {
      title: "Slug",
      tooltip: "URL-friendly unique identifier of the dish page.",
    },
    concept: {
      title: "Concept",
      tooltip: "Menu concept or brand slice this dish belongs to.",
    },
    cookingTimeMax: {
      title: "Max cooking time, min",
      tooltip: "Maximum preparation time in minutes used for delivery time estimates.",
    },
    description: {
      title: "Description",
      type: "text",
      tooltip: "Dish description shown on the product card.",
    },
    ingredients: {
      title: "Ingredients",
      type: "text",
      tooltip: "List of ingredients shown in the dish card.",
    },
    additionalInfo: {
      title: "Additional info",
      type: "text",
      tooltip: "Shown in the dish card under the ingredients, for example allergens.",
    },
    images: {
      title: "Images",
      type: "mediamanager",
      options: {
        id: "product",
        group: "products",
        accept: ["image/jpeg", "image/webp", "image/png"],
        convert: "image/jpeg",
        sizes: [
          { lg: { width: 750, height: 750 } },
          { sm: { width: 350, height: 350 } },
        ],
      } as MediaManagerOptionsField,
      tooltip: "Photos associated with this dish.",
    },
    worktime: {
      title: "Work Time",
      type: "json",
      tooltip: "Operating hours schedule when this dish is available.",
      options: {
        name: "worktime-viewer",
      },
    },
    modifiers: {
      title: "Modifiers",
      type: "json",
      tooltip: "Dish modifiers: groups of modifier options with min/max/required rules.",
    },
    tags: {
      title: "Tags",
      type: "json",
      tooltip: "Free-form labels for filtering (vegetarian, spicy, etc.).",
    },
    variants: {
      title: "Variants",
      type: "json",
      tooltip: "A size, a crust, a number of pieces: each combination is a variant with its own price, stock and pictures.",
    },
    modifier: {
      title: "Modifier",
      tooltip: "Marks this record as a modifier option rather than a standalone dish.",
    },
    promo: {
      title: "Promo",
      tooltip: "Marks this dish as participating in promotional offers.",
    },

    // --- Nutrition ---
    energyAmount: {
      title: "Energy (per 100 g)",
      tooltip: "Calories per 100 g of product.",
    },
    energyFullAmount: {
      title: "Total energy",
      tooltip: "Total calories in the entire portion.",
    },
    proteinAmount: {
      title: "Protein (per 100 g)",
      tooltip: "Protein in grams per 100 g of product.",
    },
    proteinFullAmount: {
      title: "Total protein",
      tooltip: "Total protein in grams in the entire portion.",
    },
    fatAmount: {
      title: "Fat (per 100 g)",
      tooltip: "Fat in grams per 100 g of product.",
    },
    fatFullAmount: {
      title: "Total fat",
      tooltip: "Total fat in grams in the entire portion.",
    },
    carbohydrateAmount: {
      title: "Carbohydrates (per 100 g)",
      tooltip: "Carbohydrates in grams per 100 g of product.",
    },
    carbohydrateFullAmount: {
      title: "Total carbohydrates",
      tooltip: "Total carbohydrates in grams in the entire portion.",
    },
    fiberAmount: {
      title: "Fiber (per 100 g)",
      tooltip: "Dietary fiber in grams per 100 g of product.",
    },
    fiberFullAmount: {
      title: "Total fiber",
      tooltip: "Total dietary fiber in grams in the entire portion.",
    },

    // --- SEO ---
    seoTitle: {
      title: "SEO title",
      tooltip: "Custom HTML page title for search engines.",
    },
    seoDescription: {
      title: "SEO description",
      type: "text",
      tooltip: "Meta description shown in search engine snippets.",
    },
    seoKeywords: {
      title: "SEO keywords",
      tooltip: "Meta keywords for search engines.",
    },
    seoText: {
      title: "SEO text",
      type: "text",
      tooltip: "Additional SEO text displayed on the dish page.",
    },

    // --- Read-only / calculated / system ---
    discountType: {
      title: "Discount type",
      disabled: true,
      tooltip: "Calculated discount type applied by active promotions.",
    },
    discountAmount: {
      title: "Discount amount",
      disabled: true,
      tooltip: "Calculated discount value applied by active promotions.",
    },
    salePrice: {
      title: "Sale price",
      disabled: true,
      tooltip: "Calculated discounted price of the dish.",
    },
    rmsId: {
      title: "ERP code",
      disabled: true,
      tooltip: "Dish identifier in the external ERP/RMS.",
    },
    id: {
      title: "Id",
      disabled: true,
      tooltip: "Internal dish identifier.",
    },
    customData: {
      title: "Custom data",
      type: "json",
      disabled: true,
      tooltip: "Additional metadata attached by modules or integrations.",
    },

    // --- Hidden technical / managed elsewhere ---
    createdAt: hidden(),
    updatedAt: hidden(),
    hash: hidden(),
    parentId: hidden(),
    productCategoryId: hidden(),
    isModificable: hidden(),
    favorites: hidden(),
    // The cart's recommendations are edited on their own page, "Recommendations" (`src/recommendations-manager.jsx`).
    recommendations: hidden(),
    recommendedBy: hidden(),
    recommendedForGroup: hidden(),
  };

  public static add(): CreateUpdateConfig {
    return {
      fields: {
        ...this.fields,
        id: hidden(),
        discountType: hidden(),
        discountAmount: hidden(),
        salePrice: hidden(),
        customData: hidden(),
      },
    };
  }

  public static edit(): CreateUpdateConfig {
    return { fields: this.fields };
  }
}
