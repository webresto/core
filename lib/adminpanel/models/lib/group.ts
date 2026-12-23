import { CreateUpdateConfig, FieldsModels, MediaManagerOptionsField } from "adminizer";
import { summarizeWorktime } from "../../controls/worktimeViewerHelper";

const hidden = () => ({ visible: false });

export class GroupConfig {
  static fields: FieldsModels = {
    name: {
      title: "Group name",
      tooltip: "Category name shown in the menu navigation.",
    },
    parentGroup: {
      title: "Parent group",
      tooltip: "Parent category if this group is nested.",
    },
    enable: {
      title: "Enabled",
      tooltip: "Whether this category is active.",
    },
    visible: {
      title: "Visible",
      tooltip: "Whether this category is shown on the storefront.",
    },
    isDeleted: {
      title: "Deleted",
      tooltip: "Soft-deleted category is hidden from the storefront.",
    },
    sortOrder: {
      title: "Sorting order",
      tooltip: "Display order of this category in the menu.",
    },
    slug: {
      title: "Slug",
      tooltip: "URL-friendly unique identifier of the category page.",
    },
    concept: {
      title: "Concept",
      tooltip: "Menu concept this category belongs to.",
    },
    code: {
      title: "Code",
      tooltip: "Internal code or SKU of the category.",
    },
    description: {
      title: "Description",
      type: "text",
      tooltip: "Brief category description shown on the storefront.",
    },
    additionalInfo: {
      title: "Additional info",
      type: "text",
      tooltip: "Additional information shown for this category.",
    },
    icon: {
      title: "Icon",
      tooltip: "Icon identifier or URL representing this category.",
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
      tooltip: "Images associated with this category.",
    },
    dishes: {
      title: "Dishes",
      tooltip: "Dishes belonging to this category.",
    },
    worktime: {
      title: "Work Time",
      type: "json",
      tooltip: "Operating hours schedule when this category is available.",
      options: {
        name: "worktime-viewer",
      },
    },
    modifier: {
      title: "Modifier",
      tooltip: "Marks this category as a modifier group rather than a storefront menu section.",
    },
    promo: {
      title: "Promo",
      tooltip: "Marks this category as part of promotional offers.",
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
      tooltip: "Additional SEO text displayed on the category page.",
    },

    // --- Read-only / system ---
    rmsId: {
      title: "ERP code",
      disabled: true,
      tooltip: "Category identifier in the external ERP/RMS.",
    },
    id: {
      title: "Id",
      disabled: true,
      tooltip: "Internal category identifier.",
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
    childGroups: hidden(),
    dishesPlaceholder: hidden(),
    discountAmount: hidden(),
    discountType: hidden(),
    // The cart's recommendations are edited on their own page, "Recommendations" (`src/recommendations-manager.jsx`).
    recommendations: hidden(),
    recommendedBy: hidden(),
    recommendedDishes: hidden(),
  };

  public static add(): CreateUpdateConfig {
    return {
      fields: {
        ...this.fields,
        id: hidden(),
        customData: hidden(),
      },
    };
  }

  public static edit(): CreateUpdateConfig {
    return { fields: this.fields };
  }

  public static list(): { fields: FieldsModels } {
    return {
      fields: {
        ...this.fields,
        worktime: {
          title: "Work Time",
          displayModifier(value: unknown) {
            return summarizeWorktime(value);
          },
        },
      },
    };
  }
}
