import { expect } from "chai";
import groupGenerator from "../../generators/group.generator";
import dishGenerator from "../../generators/dish.generator";

/**
 * Dish.source / Group.source (+ sourceRef): the menu import (iiko v3) marks the records it manages.
 * The adapter relies on the field being stored through createOrUpdate and on `attributes.source`
 * existing — on an old core waterline silently drops unknown attributes.
 */
describe("Dish/Group source", function () {
  it("models declare source and sourceRef", function () {
    expect(Dish.attributes).to.have.property("source");
    expect(Dish.attributes).to.have.property("sourceRef");
    expect(Group.attributes).to.have.property("source");
    expect(Group.attributes).to.have.property("sourceRef");
  });

  it("defaults to null (manual/legacy record)", async function () {
    const group = await Group.create(groupGenerator()).fetch();
    const dish = await Dish.create(dishGenerator({ parentGroup: group.id })).fetch();
    expect(group.source ?? null).to.equal(null);
    expect(dish.source ?? null).to.equal(null);
  });

  it("Group.createOrUpdate stores and updates source", async function () {
    const values = { ...groupGenerator(), source: "iiko-v3", sourceRef: "102476" };
    const created = await Group.createOrUpdate(values);
    expect(created.source).to.equal("iiko-v3");
    expect(created.sourceRef).to.equal("102476");

    const updated = await Group.createOrUpdate({ ...values, source: null, sourceRef: null });
    expect(updated.id).to.equal(created.id);
    expect(updated.source).to.equal(null);
    expect(updated.sourceRef).to.equal(null);
  });

  it("Dish.createOrUpdate stores source and keeps it on later updates", async function () {
    const group = await Group.create(groupGenerator()).fetch();
    const values = { ...dishGenerator({ parentGroup: group.id }), source: "iiko-v3", sourceRef: "102476" };
    const created = await Dish.createOrUpdate(values);
    expect(created.source).to.equal("iiko-v3");
    expect(created.sourceRef).to.equal("102476");

    const { source, sourceRef, ...withoutSource } = values;
    const updated = await Dish.createOrUpdate({ ...withoutSource, name: `${values.name} v2` });
    expect(updated.name).to.equal(`${values.name} v2`);
    expect(updated.source).to.equal("iiko-v3");
    expect(updated.sourceRef).to.equal("102476");
  });
});
