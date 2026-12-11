import { hasAccess } from "./marketing-helpers";
import { RECOMMENDATIONS_RIGHT, recommendationsForAdmin } from "./recommendations-helpers";

/** GET …/core/recommendations - everything the page "Recommendations" shows. */
export default async function GetRecommendationsController(req: any, res: any) {
  if (!hasAccess(req, res, RECOMMENDATIONS_RIGHT)) return;
  try {
    res.json(await recommendationsForAdmin());
  } catch (error) {
    sails.log.error("Core > admin > recommendations:", error);
    res.status(500).json({ error: "The recommendations are not loaded" });
  }
}
