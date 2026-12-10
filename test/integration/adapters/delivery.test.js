"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
const adapters_1 = require("../../../adapters");
const DeliveryAdapter_1 = __importDefault(require("../../../adapters/delivery/DeliveryAdapter"));
const chai_1 = require("chai");
const customer_1 = require("../../mocks/customer");
const dish_generator_1 = __importDefault(require("../../generators/dish.generator"));
describe("RMS adapter", function () {
    this.timeout(60000);
    before(async function () {
    });
    it("Delivery adapter order flow integration", async () => {
        // If item is added, then see that it stood in line.
        // Pass the test response of Messaja
        // if the Cost is added, he set
        // if item is borrowed from him
        var dishes = await Dish.find({});
        let order = await Order.create({ id: "test-delivery-adpter" }).fetch();
        await Order.addDish({ id: order.id }, dishes[0], 1, [], "", "user");
        order = await Order.findOne({ id: order.id });
        await Order.check({ id: order.id }, customer_1.customer, false, customer_1.address);
        order = await Order.findOne(order.id);
        (0, chai_1.expect)(order.deliveryCost).to.equal(0);
        (0, chai_1.expect)(order.deliveryItem).to.equal(null);
        // Flat delivery cost
        const deliveryCost = 2.75;
        await Settings.set("DELIVERY_COST", { key: "DELIVERY_COST", value: deliveryCost });
        await Order.check({ id: order.id }, customer_1.customer, false, customer_1.address);
        order = await Order.findOne(order.id);
        (0, chai_1.expect)(order.deliveryCost).to.equal(2.75);
        (0, chai_1.expect)(order.deliveryItem).to.equal(null);
        // check self service
        await Order.check({ id: order.id }, customer_1.customer, true);
        order = await Order.findOne(order.id);
        (0, chai_1.expect)(order.delivery).to.equal(null);
        (0, chai_1.expect)(order.deliveryDescription).to.equal('');
        (0, chai_1.expect)(order.deliveryCost).to.equal(0);
        (0, chai_1.expect)(order.deliveryItem).to.equal(null);
        // Delivery item
        const deliveryItem = dishes[2];
        await Settings.set("DELIVERY_ITEM", { key: "DELIVERY_ITEM", value: deliveryItem.id });
        await Order.check({ id: order.id }, customer_1.customer, false, customer_1.address);
        order = await Order.findOne(order.id);
        (0, chai_1.expect)(order.delivery.allowed).to.equal(true);
        (0, chai_1.expect)(order.deliveryCost).to.equal(deliveryItem.price);
        (0, chai_1.expect)(order.deliveryItem).to.equal(deliveryItem.id);
        // Delivery message
        const deliveryMessage = "Test123 123 %%%";
        await Settings.set("DELIVERY_MESSAGE", { key: "DELIVERY_MESSAGE", value: deliveryMessage });
        await Order.check({ id: order.id }, customer_1.customer, false, customer_1.address);
        order = await Order.findOne(order.id);
        (0, chai_1.expect)(order.delivery.allowed).to.equal(true);
        (0, chai_1.expect)(order.deliveryDescription).to.equal(deliveryMessage);
        const freeDeliveryFrom = 333;
        await Settings.set("FREE_DELIVERY_FROM", { key: "FREE_DELIVERY_FROM", value: freeDeliveryFrom });
        await Order.addDish({ id: order.id }, dishes[3], Math.ceil(freeDeliveryFrom / dishes[3].price), [], "", "user");
        await Order.check({ id: order.id }, customer_1.customer, false, customer_1.address);
        order = await Order.findOne(order.id);
        (0, chai_1.expect)(order.delivery.allowed).to.equal(true);
        (0, chai_1.expect)(order.deliveryDescription).to.equal('');
        (0, chai_1.expect)(order.deliveryCost).to.equal(0);
        (0, chai_1.expect)(order.deliveryItem).to.equal(null);
        order = await Order.findOne(order.id);
        const minDeliveryAmount = order.basketTotal + 100;
        await Settings.set("MIN_DELIVERY_AMOUNT", { key: "MIN_DELIVERY_AMOUNT", value: minDeliveryAmount });
        await Order.check({ id: order.id }, customer_1.customer, false, customer_1.address);
        order = await Order.findOne(order.id);
        (0, chai_1.expect)(order.total > minDeliveryAmount).to.equal(false);
        (0, chai_1.expect)(order.delivery.message).to.contain(String(minDeliveryAmount));
        await Settings.set("MIN_DELIVERY_AMOUNT", { key: "MIN_DELIVERY_AMOUNT", value: 0 });
    });
    it("FREE_DELIVERY_FROM: 0 means no threshold, the threshold sum itself is free", async () => {
        const dish = await Dish.createOrUpdate((0, dish_generator_1.default)({ name: "free delivery threshold dish", price: 100, concept: undefined }));
        await Settings.set("DELIVERY_ITEM", { key: "DELIVERY_ITEM", value: "" });
        await Settings.set("DELIVERY_MESSAGE", { key: "DELIVERY_MESSAGE", value: "" });
        await Settings.set("DELIVERY_COST", { key: "DELIVERY_COST", value: 50 });
        let order = await Order.create({ id: "test-free-delivery-from" }).fetch();
        await Order.addDish({ id: order.id }, dish, 3, [], "", "user");
        // 0 (the default) used to make every non-empty basket free
        await Settings.set("FREE_DELIVERY_FROM", { key: "FREE_DELIVERY_FROM", value: 0 });
        await Order.check({ id: order.id }, customer_1.customer, false, customer_1.address);
        order = await Order.findOne(order.id);
        (0, chai_1.expect)(order.deliveryCost).to.equal(50);
        (0, chai_1.expect)(order.delivery.freeDeliveryFrom).to.equal(null);
        // basket 300 is below 301
        await Settings.set("FREE_DELIVERY_FROM", { key: "FREE_DELIVERY_FROM", value: 301 });
        await Order.check({ id: order.id }, customer_1.customer, false, customer_1.address);
        order = await Order.findOne(order.id);
        (0, chai_1.expect)(order.deliveryCost).to.equal(50);
        // the threshold goes with the delivery so the cart can show "1 left until free delivery"
        (0, chai_1.expect)(order.delivery.freeDeliveryFrom).to.equal(301);
        // basket 300 is exactly the threshold
        await Settings.set("FREE_DELIVERY_FROM", { key: "FREE_DELIVERY_FROM", value: 300 });
        await Order.check({ id: order.id }, customer_1.customer, false, customer_1.address);
        order = await Order.findOne(order.id);
        (0, chai_1.expect)(order.deliveryCost).to.equal(0);
        (0, chai_1.expect)(order.delivery.allowed).to.equal(true);
        (0, chai_1.expect)(order.delivery.freeDeliveryFrom).to.equal(300);
        (0, chai_1.expect)(order.total).to.equal(300);
        await Settings.set("FREE_DELIVERY_FROM", { key: "FREE_DELIVERY_FROM", value: 0 });
        await Settings.set("DELIVERY_COST", { key: "DELIVERY_COST", value: 0 });
    });
    it("cart without an address: the default adapter prices the delivery already", async () => {
        const dish = await Dish.createOrUpdate((0, dish_generator_1.default)({ name: "no address threshold dish", price: 100, concept: undefined }));
        await Settings.set("DELIVERY_ITEM", { key: "DELIVERY_ITEM", value: "" });
        await Settings.set("DELIVERY_MESSAGE", { key: "DELIVERY_MESSAGE", value: "" });
        await Settings.set("DELIVERY_COST", { key: "DELIVERY_COST", value: 170 });
        await Settings.set("MIN_DELIVERY_AMOUNT", { key: "MIN_DELIVERY_AMOUNT", value: 600 });
        await Settings.set("FREE_DELIVERY_FROM", { key: "FREE_DELIVERY_FROM", value: 1000 });
        let order = await Order.create({ id: "test-threshold-without-address" }).fetch();
        await Order.addDish({ id: order.id }, dish, 3, [], "", "user");
        await Order.updateOne({ id: order.id }).set({ selfService: false, address: null });
        // 300: below the minimum order
        await Order.countCart({ id: order.id });
        order = await Order.findOne(order.id);
        (0, chai_1.expect)(order.delivery.preliminary).to.equal(true);
        (0, chai_1.expect)(order.delivery.allowed).to.equal(false);
        (0, chai_1.expect)(order.delivery.message).to.contain("600");
        (0, chai_1.expect)(order.delivery.freeDeliveryFrom).to.equal(1000);
        (0, chai_1.expect)(order.deliveryCost).to.equal(0);
        // 700: the flat cost goes into the total without an address
        await Order.addDish({ id: order.id }, dish, 4, [], "", "user");
        order = await Order.findOne(order.id);
        (0, chai_1.expect)(order.basketTotal).to.equal(700);
        (0, chai_1.expect)(order.delivery.preliminary).to.equal(true);
        (0, chai_1.expect)(order.delivery.allowed).to.equal(true);
        (0, chai_1.expect)(order.deliveryCost).to.equal(170);
        (0, chai_1.expect)(order.total).to.equal(870);
        // 1000: free
        await Order.addDish({ id: order.id }, dish, 3, [], "", "user");
        order = await Order.findOne(order.id);
        (0, chai_1.expect)(order.deliveryCost).to.equal(0);
        (0, chai_1.expect)(order.delivery.allowed).to.equal(true);
        (0, chai_1.expect)(order.total).to.equal(1000);
        // self service: no delivery
        await Order.updateOne({ id: order.id }).set({ selfService: true });
        await Order.countCart({ id: order.id });
        order = await Order.findOne(order.id);
        (0, chai_1.expect)(order.delivery).to.equal(null);
        (0, chai_1.expect)(order.deliveryCost).to.equal(0);
        await Settings.set("DELIVERY_COST", { key: "DELIVERY_COST", value: 0 });
        await Settings.set("MIN_DELIVERY_AMOUNT", { key: "MIN_DELIVERY_AMOUNT", value: 0 });
        await Settings.set("FREE_DELIVERY_FROM", { key: "FREE_DELIVERY_FROM", value: 0 });
    });
    it("cart without an address: an adapter that prices by address gives only the threshold", async () => {
        class ByAddressAdapter extends DeliveryAdapter_1.default {
            async calculate() { throw new Error("must not be called without an address"); }
            async checkAbility() { return null; }
            async getFreeDeliveryFrom() { return 1500; }
        }
        const original = adapters_1.Delivery.instanceDeliveryAdapter;
        adapters_1.Delivery.instanceDeliveryAdapter = new ByAddressAdapter();
        try {
            const dish = await Dish.createOrUpdate((0, dish_generator_1.default)({ name: "by address adapter dish", price: 100, concept: undefined }));
            let order = await Order.create({ id: "test-by-address-adapter" }).fetch();
            await Order.addDish({ id: order.id }, dish, 3, [], "", "user");
            await Order.updateOne({ id: order.id }).set({ selfService: false, address: null });
            await Order.countCart({ id: order.id });
            order = await Order.findOne(order.id);
            (0, chai_1.expect)(order.delivery.preliminary).to.equal(undefined);
            (0, chai_1.expect)(order.delivery.allowed).to.equal(false);
            (0, chai_1.expect)(order.delivery.freeDeliveryFrom).to.equal(1500);
            (0, chai_1.expect)(order.deliveryCost).to.equal(0);
        }
        finally {
            adapters_1.Delivery.instanceDeliveryAdapter = original;
        }
    });
    it("cart address without a city: countCart takes CITY and calculates the delivery in the cart", async () => {
        const dish = await Dish.createOrUpdate((0, dish_generator_1.default)({ name: "cart delivery city dish", price: 100, concept: undefined }));
        await Settings.set("CITY", { key: "CITY", value: "Test City" });
        await Settings.set("DELIVERY_COST", { key: "DELIVERY_COST", value: 50 });
        await Settings.set("MIN_DELIVERY_AMOUNT", { key: "MIN_DELIVERY_AMOUNT", value: 500 });
        let order = await Order.create({ id: "test-cart-delivery-city" }).fetch();
        await Order.addDish({ id: order.id }, dish, 3, [], "", "user");
        // the storefront sets the address in the cart (orderUpdate) without a city and without Order.check
        await Order.updateOne({ id: order.id }).set({ selfService: false, address: { street: "Courtlandt Ave", home: "681", city: null } });
        await Order.countCart({ id: order.id });
        order = await Order.findOne(order.id);
        (0, chai_1.expect)(order.state).to.equal("CART");
        (0, chai_1.expect)(order.address.city).to.equal("Test City");
        (0, chai_1.expect)(order.delivery.allowed).to.equal(false);
        (0, chai_1.expect)(order.delivery.message).to.contain("500");
        // above the minimum: the cart gets the delivery cost
        await Settings.set("MIN_DELIVERY_AMOUNT", { key: "MIN_DELIVERY_AMOUNT", value: 0 });
        await Order.countCart({ id: order.id });
        order = await Order.findOne(order.id);
        (0, chai_1.expect)(order.delivery.allowed).to.equal(true);
        (0, chai_1.expect)(order.deliveryCost).to.equal(50);
        await Settings.set("DELIVERY_COST", { key: "DELIVERY_COST", value: 0 });
    });
});
