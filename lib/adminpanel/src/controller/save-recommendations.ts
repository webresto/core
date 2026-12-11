import { recommendationLinks, Refusal, saveRecommendationLinks } from "../../../menu/recommendation-links";
import { hasAccess } from "./marketing-helpers";
import { RECOMMENDATIONS_RIGHT } from "./recommendations-helpers";

/** POST …/core/recommendations - one kind of links, whole (`saveRecommendationLinks`); answers the page anew. */
export default async function SaveRecommendationsController(req: any, res: any) {
  if (!hasAccess(req, res, RECOMMENDATIONS_RIGHT)) return;
  try {
    await saveRecommendationLinks(req.body);
    res.json(await recommendationLinks());
  } catch (error) {
    if (error instanceof Refusal) return res.status(400).json({ error: error.message });
    sails.log.error("Core > admin > recommendations:", error);
    res.status(500).json({ error: "The recommendations are not saved" });
  }
}
