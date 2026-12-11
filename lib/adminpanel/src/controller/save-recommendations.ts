import { hasAccess } from "./marketing-helpers";
import { RECOMMENDATIONS_RIGHT, Refusal, recommendationsForAdmin, saveRecommendations } from "./recommendations-helpers";

/** POST …/core/recommendations - one kind of links, whole (`saveRecommendations`); answers the page anew. */
export default async function SaveRecommendationsController(req: any, res: any) {
  if (!hasAccess(req, res, RECOMMENDATIONS_RIGHT)) return;
  try {
    await saveRecommendations(req.body);
    res.json(await recommendationsForAdmin());
  } catch (error) {
    if (error instanceof Refusal) return res.status(400).json({ error: error.message });
    sails.log.error("Core > admin > recommendations:", error);
    res.status(500).json({ error: "The recommendations are not saved" });
  }
}
