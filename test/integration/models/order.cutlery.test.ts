import { expect } from "chai";

describe("Cutlery in the order", function () {
  this.timeout(60000);

  const orderId = "order-cutlery";
  const cutleryRows = () => OrderDish.find({ order: orderId, addedBy: "cutlery" });

  before(async function () {
    await Settings.set("ORDER_CUTLERY_AS_DISH", require("../../../settings/order_cutlery_as_dish.json"));
    await Settings.set("ORDER_CUTLERY_DISH_ID", require("../../../settings/order_cutlery_dish_id.json"));
    await Settings.set("ORDER_CUTLERY_FREE_COUNT", require("../../../settings/order_cutlery_free_count.json"));
  });

  afterEach(async function () {
    await Settings.set("ORDER_CUTLERY_AS_DISH", { value: false });
    await Settings.set("ORDER_CUTLERY_DISH_ID", { value: "" });
    await Settings.set("ORDER_CUTLERY_FREE_COUNT", { value: 0 });
  });

  it("applies the free allowance to one cutlery line and removes the line when disabled or the cart is empty", async function () {
    expect(await Settings.get("ORDER_CUTLERY_FREE_COUNT")).to.equal(0);
    const food = await Dish.create({ name: "Food", price: 100, balance: -1 }).fetch();
    const cutlery = await Dish.create({ name: "Cutlery", price: 10, balance: -1, visible: false }).fetch();
    await Order.create({ id: orderId, personsCount: "2", selfService: true });
    await Settings.set("ORDER_CUTLERY_DISH_ID", { value: cutlery.id });
    await Order.addDish({ id: orderId }, food, 1, [], "", "user");
    expect(await cutleryRows()).to.have.length(0);

    await Settings.set("ORDER_CUTLERY_AS_DISH", { value: true });
    let order = await Order.countCart({ id: orderId });
    expect(order).to.include({ basketTotal: 100, total: 120, dishesCount: 1 });
    let rows = await cutleryRows();
    expect(rows).to.have.length(1);
    expect(rows[0]).to.include({ dish: cutlery.id, amount: 2, itemTotal: 20 });
    const cutleryRowId = rows[0].id;

    await Settings.set("ORDER_CUTLERY_FREE_COUNT", { value: 1 });
    order = await Order.countCart({ id: orderId });
    expect(order).to.include({ basketTotal: 100, total: 110, dishesCount: 1 });
    rows = await cutleryRows();
    expect(rows).to.have.length(1);
    expect(rows[0]).to.include({ id: cutleryRowId, amount: 2, itemTotal: 10, itemPrice: 5 });

    await Order.update({ id: orderId }, { personsCount: "3" });
    order = await Order.countCart({ id: orderId });
    expect(order.total).to.equal(120);
    rows = await cutleryRows();
    expect(rows).to.have.length(1);
    expect(rows[0]).to.include({ id: cutleryRowId, amount: 3, itemTotal: 20 });

    await Settings.set("ORDER_CUTLERY_FREE_COUNT", { value: 4 });
    order = await Order.countCart({ id: orderId });
    expect(order.total).to.equal(100);
    rows = await cutleryRows();
    expect(rows).to.have.length(1);
    expect(rows[0]).to.include({ id: cutleryRowId, amount: 3, itemTotal: 0, itemPrice: 0 });

    await Order.update({ id: orderId }, { personsCount: "" });
    order = await Order.countCart({ id: orderId });
    expect(order.total).to.equal(100);
    expect(await cutleryRows()).to.have.length(0);

    await Order.update({ id: orderId }, { personsCount: "3" });
    await Order.countCart({ id: orderId });
    await Settings.set("ORDER_CUTLERY_AS_DISH", { value: false });
    order = await Order.countCart({ id: orderId });
    expect(order).to.include({ total: 100, personsCount: "3" });
    expect(await cutleryRows()).to.have.length(0);

    await Settings.set("ORDER_CUTLERY_AS_DISH", { value: true });
    await Order.countCart({ id: orderId });
    const foodRow = await OrderDish.findOne({ order: orderId, addedBy: "user" });
    await Order.removeDish({ id: orderId }, foodRow, 1);
    order = await Order.findOne({ id: orderId });
    expect(order).to.include({ total: 0, dishesCount: 0 });
    expect(await cutleryRows()).to.have.length(0);
  });
});
