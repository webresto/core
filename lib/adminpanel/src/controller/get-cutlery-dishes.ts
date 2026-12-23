export default async function GetCutleryDishesController(req: any, res: any) {
  if (!req.user?.isAdministrator) return res.sendStatus(403);

  const id = String(req.query.id || "").trim();
  const query = String(req.query.q || "").trim().slice(0, 100);
  try {
    const where = id ? { id } : {
      isDeleted: false,
      enable: true,
      modifier: false,
      ...(query ? { or: [{ name: { contains: query } }, { code: { contains: query } }] } : {}),
    };
    const dishes = await Dish.find({ where, limit: 30 }).sort("name ASC");
    return res.json(dishes.map(({ id, name, code }) => ({ id, name, code })));
  } catch (error) {
    sails.log.error("Get cutlery dishes error", error);
    return res.sendStatus(500);
  }
}
