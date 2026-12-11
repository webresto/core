import { adminModuleUrl } from "../../adminModules";
import { getInertiaLocaleAndMessages } from "./i18n-messages";
import { hasAccess } from "./marketing-helpers";
import { RECOMMENDATIONS_RIGHT } from "./recommendations-helpers";

/** The page "Recommendations": what the cart suggests to add - the common set and the links of sections and dishes. */
export default function RecommendationsManagerController(req: any, res: any) {
  const { locale, messages } = getInertiaLocaleAndMessages(req);
  if (!hasAccess(req, res, RECOMMENDATIONS_RIGHT)) return;

  return req.Inertia.render({
    component: "module",
    props: { moduleComponent: adminModuleUrl("RecommendationsManager"), locale, messages },
  });
}
