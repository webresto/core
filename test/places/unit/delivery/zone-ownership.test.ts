import { expect } from "chai";
import {
  ZoneOwnership,
  changedSourceOwnedFields,
  pickOperatorFields,
  zoneIsLocked,
  zoneSourceIsInactive,
} from "../../../../adapters/delivery/default/zone-ownership";

/**
 * Who may write what on a zone.
 *
 * The rule the whole module rests on: an adapter that can synchronise zones owns
 * their geometry, and the operator owns the commercial terms around it. These
 * are the two halves of that rule — the predicate the editor and the API share,
 * and the import stepping around a zone an operator has taken over.
 */
describe("Delivery zone ownership", function () {
  const ring = [
    [9, 9],
    [11, 9],
    [11, 11],
    [9, 9],
  ];
  const otherRing = [
    [9, 9],
    [12, 9],
    [12, 12],
    [9, 9],
  ];

  const synced = {
    id: "zone-1",
    source: "kml",
    externalId: "external-1",
    name: "Zone 1",
    polygon: ring,
    deliveryCost: 200,
  } as any;

  /** Ownership as the page reads it: which cities have a map link. */
  function ownershipOf(urls: Record<string, string>, terms: string[] = []): ZoneOwnership {
    const urlFor = (city: string | null | undefined) => urls[city || ""] ?? null;
    return {
      sourceUrls: urls,
      activeSourceFor: (city) => (urlFor(city) ? "kml" : null),
      sourceUrlFor: urlFor,
      sourceTermsFor: (city) => (urlFor(typeof city === "string" ? city : (city?.id ?? null)) ? terms : []),
    };
  }

  describe("the lock", function () {
    const synchronised = ownershipOf({ "": "https://maps.example/1" });

    it("locks a zone owned by the source configured for its city", function () {
      expect(zoneIsLocked(synced, synchronised)).to.equal(true);
    });

    it("leaves a local zone alone", function () {
      expect(zoneIsLocked({ id: "zone-2", source: null } as any, synchronised)).to.equal(false);
    });

    it("releases a zone whose city no longer has a link", function () {
      // Nothing will overwrite it, and a frozen polygon with no way to fix it is
      // worse than an editable one.
      expect(zoneIsLocked(synced, ownershipOf({}))).to.equal(false);
      expect(zoneSourceIsInactive(synced, ownershipOf({}))).to.equal(true);
    });

    it("locks only the city that has a link", function () {
      // The defect the per-city rule fixes: one configured city used to lock the
      // polygons of every other one.
      const perCity = ownershipOf({ "city-1": "https://maps.example/city-1" });
      const inCity1 = { ...synced, city: "city-1" };
      const inCity2 = { ...synced, city: "city-2" };

      expect(zoneIsLocked(inCity1, perCity)).to.equal(true);
      expect(zoneIsLocked(inCity2, perCity)).to.equal(false);
    });
  });

  describe("the whitelist", function () {
    const posted = {
      name: "Zone 1 renamed",
      polygon: otherRing,
      source: "kml",
      externalId: "external-2",
      deliveryCost: 350,
      enable: false,
      description: "terms",
    } as any;

    it("keeps the operator's fields and drops the source's", function () {
      const kept = pickOperatorFields(posted);
      expect(kept).to.not.have.any.keys("name", "polygon", "source", "externalId");
      expect(kept.deliveryCost).to.equal(350);
      expect(kept.enable).to.equal(false);
      expect(kept.description).to.equal("terms");
    });

    it("does not call re-posting the same geometry an edit", function () {
      // The editor sends the whole zone on every save, so equality is the normal
      // case and must not produce an error.
      expect(changedSourceOwnedFields(synced, { ...synced, deliveryCost: 999 })).to.deep.equal([]);
    });

    it("names the source-owned fields a request would change", function () {
      expect(changedSourceOwnedFields(synced, { ...synced, polygon: otherRing })).to.deep.equal(["polygon"]);
      expect(changedSourceOwnedFields(synced, { ...synced, name: "Zone 2", externalId: "external-9" }))
        .to.deep.equal(["name", "externalId"]);
    });

    it("counts the terms the source states as its own: the least sum of a restaurant system's map", function () {
      const terms = ownershipOf({ "": "https://erp.example/zones.kml" }, ["minOrderTotal"]).sourceTermsFor(null);
      expect(terms).to.deep.equal(["minOrderTotal"]);
      expect(changedSourceOwnedFields({ ...synced, minOrderTotal: 600 }, { ...synced, minOrderTotal: 500 }, terms)).to.deep.equal(["minOrderTotal"]);
      expect(changedSourceOwnedFields({ ...synced, minOrderTotal: 600 }, { ...synced, minOrderTotal: 600, deliveryCost: 0 }, terms)).to.deep.equal([]);
      const kept = pickOperatorFields({ ...posted, minOrderTotal: 500 }, terms);
      expect(kept).to.not.have.any.keys("minOrderTotal");
      expect(kept.deliveryCost).to.equal(350);
    });
  });
});
