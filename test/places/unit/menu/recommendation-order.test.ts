import { expect } from "chai";
import { firstOnce, pickFill, shuffleBySeed, sortByIds } from "../../../../lib/menu/recommendation-order";

const items = (...ids: string[]) => ids.map((id) => ({ id }));
const ids = (rows: { id: string }[]) => rows.map((row) => row.id);

describe("The order of the cart's recommendations", function () {
  const ten = items("a", "b", "c", "d", "e", "f", "g", "h", "i", "j");

  it("the same seed - the same order, whatever the order given", function () {
    const once = ids(shuffleBySeed(ten, "order-1"));
    expect(ids(shuffleBySeed([...ten].reverse(), "order-1"))).to.deep.equal(once);
    expect(once).to.have.members(ids(ten));
  });

  it("a dish that drops out leaves the others where they were", function () {
    const all = ids(shuffleBySeed(ten, "order-1"));
    const without = ids(shuffleBySeed(ten.filter((item) => item.id !== all[3]), "order-1"));
    expect(without).to.deep.equal(all.filter((id) => id !== all[3]));
  });

  it("another seed - another order", function () {
    expect(ids(shuffleBySeed(ten, "order-2"))).to.not.deep.equal(ids(shuffleBySeed(ten, "order-1")));
  });

  it("sortByIds keeps the order of the ids and skips the missing", function () {
    expect(ids(sortByIds(items("a", "b", "c"), ["c", "x", "a"]))).to.deep.equal(["c", "a"]);
  });

  it("firstOnce keeps a dish at its first place and drops the excluded", function () {
    expect(ids(firstOnce(items("a", "b", "a", "c", "b"), new Set(["c"])))).to.deep.equal(["a", "b"]);
  });

  it("the fill takes the middle of the prices, in the order of the seed", function () {
    const dishes = [10, 50, 100, 200, 300, 400, 500, 600, 700, 800, 1000].map((price) => ({ id: `d${price}`, price }));
    const fill = pickFill(dishes, 3, "order-1");
    expect(fill).to.have.length(3);
    for (const dish of fill) expect(dish.price).to.be.within(200, 800);
    expect(ids(pickFill(dishes, 3, "order-1"))).to.deep.equal(ids(fill));
  });

  it("the fill takes all when there are few, and none of nothing", function () {
    const dishes = [{ id: "a", price: 10 }, { id: "b", price: 1000 }];
    expect(ids(pickFill(dishes, 8, "order-1"))).to.have.members(["a", "b"]);
    expect(pickFill([], 8, "order-1")).to.deep.equal([]);
  });
});
