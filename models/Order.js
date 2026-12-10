"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.SERVICE_TYPES = void 0;
const uuid_1 = require("uuid");
const decimal_js_1 = __importDefault(require("decimal.js"));
const phoneValidByMask_1 = require("../lib/phoneValidByMask");
const OrderHelper_1 = require("../lib/order/OrderHelper");
const AuthService_1 = __importDefault(require("../lib/AuthService"));
const cancelPaymentDialog_1 = require("../lib/order/cancelPaymentDialog");
const isValue_1 = require("../utils/isValue");
const promotion_code_1 = require("../lib/promotion-code");
const cooking_place_1 = require("../lib/menu/cooking-place");
const kitchen_assignment_1 = require("../lib/order/kitchen-assignment");
const soft_delivery_1 = require("../lib/delivery/soft-delivery");
const rms_time_1 = require("../lib/delivery/rms-time");
const coordinate_1 = require("../lib/address/coordinate");
const given_1 = require("../lib/address/given");
const dish_place_balance_1 = require("../lib/menu/dish-place-balance");
const variants_1 = require("../lib/menu/variants");
const order_timing_1 = require("../lib/order/order-timing");
const bindLocales_1 = require("../hook/bindLocales");
const ProductModifier_1 = require("../lib/ProductModifier");
const OrderStateFlow_1 = require("../lib/order/OrderStateFlow");
const order_stops_1 = require("../lib/order/order-stops");
const zonedTime_1 = require("../utils/zonedTime");
const NotificationService_1 = require("../lib/notifications/NotificationService");
/**
 * How the customer gets the food.
 *
 * `delivery` needs an address, the other two need a point — and they need
 * different things of it: a counter can hand an order over without having a
 * room to eat it in.
 */
exports.SERVICE_TYPES = ["delivery", "pickup", "dine-in"];
/** Journal messages for what a route planner answered during `countCart`. */
const ROUTE_LOG = {
    planned: "countCart: route planned",
    refused: "countCart: route refused",
};
const OrderLogHelper_1 = __importDefault(require("../lib/order/OrderLogHelper"));
const timezone_1 = require("../lib/timezone");
const ORDERED_STATES = ["ORDER", "COOKING", "ON_THE_WAY"];
/**
 * `Message.code` of "a recount took products out of the basket": `data` is
 * `{ orderId, dishes: [{ id, name, amount, left }] }`, `amount` - the pieces taken, `left` - the pieces the basket still
 * has (0 - the product is gone). Apart from the refusal codes of `check` (1, 2, 5, 15…), which the same field carries.
 */
const CART_TRIMMED_MESSAGE_CODE = 100;
/**
 * A refusal the storefront tells by its code, not by its words: GraphQL `errors[].extensions`, which formatError of
 * graphql passes of an error that has them. The words are translated: a storefront that does not know the code shows
 * them as they are.
 */
function refusal(message, extensions) {
    return Object.assign(new Error(message), { extensions });
}
/**
 * A product refused to the customer (`addDish`, `setCount`): `DISH_UNAVAILABLE` - the kitchen has none of the dish or
 * fewer pieces than asked, `balance` - the pieces it has (0 - none); `MODIFIERS_UNAVAILABLE` - the options chosen are
 * short.
 */
function productRefusal(code, dish, balance = 0) {
    const name = dish.name ?? String(dish.id);
    if (code === "MODIFIERS_UNAVAILABLE")
        return refusal(sails.__("The options chosen for «%s» ran out", name), { code, dishId: dish.id });
    const message = balance > 0
        ? sails.__("«%s»: the kitchen has only %s pcs. left", name, String(balance))
        : sails.__("«%s» ran out - it cannot be added", name);
    return refusal(message, { code, dishId: dish.id, balance });
}
let attributes = {
    /** Id  */
    id: {
        type: "string",
    },
    /** last 8 chars from id */
    shortId: "string",
    /** Business order timestamp in seconds since 1970 */
    orderedAt: {
        type: "number",
        allowNull: true,
    },
    /** Business completion timestamp in seconds since 1970 */
    completedAt: {
        type: "number",
        allowNull: true,
    },
    /** Stateflow field */
    state: "string",
    /** Concept string */
    // TODO: rework type to string[]
    // concept: "string",
    concept: {
        type: "json",
    },
    /** the basket contains mixed types of concepts */
    isMixedConcept: "boolean",
    dishes: {
        collection: "OrderDish",
        via: "order",
    },
    // /** */
    // discount: "json" as any,
    paymentMethod: {
        model: "PaymentMethod",
    },
    /** */
    paymentMethodTitle: "string",
    paid: {
        type: "boolean",
        defaultsTo: false,
    },
    /** */
    isPaymentPromise: {
        type: "boolean",
        defaultsTo: true,
    },
    /**
     * The property displays the state of promotion.
     * To understand what was happening with the order in the adapter of promoters.
     *
     * This property can be used to portray the representations of promotions at the front
     */
    promotionState: {
        type: "json"
    },
    /**
     * It's worth collecting errors to simplify debugging
     */
    promotionErrors: {
        type: "json"
    },
    /**
     * hidden in api
     */
    promotionCode: {
        model: "promotionCode",
    },
    promotionCodeDescription: {
        type: "string",
        allowNull: true
    },
    promotionCodeString: {
        type: "string",
        allowNull: true
    },
    /**
     * The discount will be applied to basketTotal during countCart
     * This will be cleared before passing promotions count
     */
    promotionFlatDiscount: {
        type: "number",
        defaultsTo: 0,
    },
    /**
     * Promotion may estimate shipping costs, and if this occurs,
     * then the calculation of delivery through the adapter will be ignored.
     */
    promotionDelivery: {
        type: "json"
    },
    /**
    * The user's locale is a priority, the cart locale may not be installed, then the default locale of the site will be selected.
    locale: {
      type: "string",
      // isIn:  todo
      allowNull: true
    } as unknown as string,
    */
    /**
     * Date until promocode is valid
     * This is needed for calculating promotion in realtime without a request in DB
     */
    promotionCodeCheckValidTill: {
        type: "string",
        allowNull: true
    },
    /**
     * If you set this field through promotion, then the order will not be possible to order
     */
    promotionUnorderable: {
        type: "boolean",
    },
    /**
     ** Means that the basket was modified by the adapter,
     * It also prevents the repeat call of the action of the handler of the handler
     * */
    isPromoting: {
        type: "boolean"
    },
    /** */
    dishesCount: "number",
    uniqueDishes: "number",
    modifiers: "json", //TODO? for what?
    customer: "json",
    address: "json",
    comment: "string",
    personsCount: "string",
    /**
     * The table a dine-in order is served at, as the venue calls it: "12", "У окна", "Терраса-3".
     *
     * A string and not a relation, because there is no directory of tables yet: a POS writes what the
     * waiter typed, the board and the print show it, and an RMS that takes table ids (iiko's
     * `tableIds`) maps it when the directory arrives. Empty for delivery and pickup.
     */
    table: {
        type: "string",
        allowNull: true,
    },
    /** The desired date and delivery time*/
    date: {
        type: "string",
        allowNull: true
    },
    problem: {
        type: "boolean",
        defaultsTo: false,
    },
    /** */
    rmsDelivered: {
        type: "boolean",
        defaultsTo: false,
    },
    /** */
    rmsId: "string",
    rmsOrderNumber: "string",
    rmsOrderData: "json",
    rmsDeliveryDate: "string",
    rmsErrorMessage: "string",
    rmsErrorCode: "string",
    rmsStatusCode: "string",
    rmsOrderStatus: "string",
    pickupPoint: {
        model: "Place",
    },
    /**
     * Every kitchen this order is cooked at, in route order.
     *
     * The first is the one the kitchen resolver assigned — read it through
     * `primaryCookingPoint` — and a route only appends the kitchens it adds; one
     * kitchen is a list of one. Empty while no kitchen can be named — no address
     * yet, no coordinate, every kitchen closed: the menu is then read at the
     * kitchens the order could still end up at, and checkout refuses the order
     * unless soft delivery calculation hands it to an operator.
     *
     * Stored, not computed on read. A route is decided once and then acted on:
     * couriers are told, kitchens are told, and a list that recomputed itself
     * from current stock would answer differently tomorrow than it did when the
     * order was placed.
     */
    cookingPoints: {
        type: "json",
        defaultsTo: [],
    },
    /**
     * How long the customer is willing to wait, in minutes, for an ASAP order.
     *
     * Mutually exclusive with `date`: an order is either "as soon as you can, but
     * no later than this" or "at this time". Both filled in is not a stricter
     * order, it is two different orders, so it is refused rather than reconciled.
     */
    maxWaitMinutes: {
        type: "number",
        allowNull: true,
    },
    /**
     * How the customer gets the food: a courier brings it, they collect it, or
     * they eat at the point.
     *
     * `pickup` and `dine-in` are one thing to the kitchen — the point the customer
     * chose cooks the order — and two different things to the point: a counter in
     * a mall hands orders over without a room to sit in. That is why this is a
     * type and not the boolean it replaces.
     */
    serviceType: {
        type: "string",
        isIn: exports.SERVICE_TYPES,
        defaultsTo: "delivery",
    },
    delivery: {
        type: "json"
    },
    /**
     * @deprecated What the last recount has to tell the customer, translated by
     * core into the site's language.
     * TODO: move to DialogBox.
     */
    message: "string",
    /** order total weight */
    totalWeight: {
        type: "number",
        defaultsTo: 0,
    },
    /** Change */
    trifleFrom: {
        type: "number",
        defaultsTo: 0,
    },
    /** Sum of all bonuses */
    bonusesTotal: {
        type: "number",
        defaultsTo: 0,
    },
    spendBonus: {
        type: "json"
    },
    /** total = basketTotal + delivery.cost - discountTotal - bonusesTotal */
    total: {
        type: "number",
        defaultsTo: 0,
    },
    /**
      * Sum dishes user added
      */
    basketTotal: {
        type: "number",
        defaultsTo: 0,
    },
    /**
     * Calculated discount, not recommend for changing
     *
     * !!! This field is for visual display, do not use it for transmission to the payment gateway
     */
    discountTotal: {
        type: "number",
        defaultsTo: 0,
    },
    orderDate: "string",
    // orderDateLimit: "string",
    /**
     * @experimental
     * This field allows you to somehow mark the recycle bin, although this is not used in current versions of the kernel.
     * Designed for creating some custom logic, through visual programming or through modules.
     */
    tag: "string",
    deviceId: "string",
    orderedOnPlatform: {
        type: "string",
        allowNull: true
    },
    /**
     * A number that will change every time the order is changed
     */
    nonce: {
        type: "number",
        defaultsTo: 0,
    },
    /**
     * Populated order stringify hash
     */
    hash: "string",
    /**
     * Add IP, UserAgent for anonymous cart
     */
    user: {
        model: "user",
    },
    customData: "json",
    /** Order logs */
    logs: {
        type: "json",
        defaultsTo: []
    },
};
let Model = {
    get ORDERED_STATES() {
        return ORDERED_STATES;
    },
    isOrderedState(state) {
        return this.ORDERED_STATES.includes(state);
    },
    beforeCreate(orderInit, cb) {
        if (!orderInit.id) {
            orderInit.id = (0, uuid_1.v4)();
        }
        if (!orderInit.shortId) {
            orderInit.shortId = orderInit.id.substr(orderInit.id.length - 8).toUpperCase();
        }
        if (typeof orderInit.orderedAt === "undefined") {
            orderInit.orderedAt = null;
        }
        if (typeof orderInit.completedAt === "undefined") {
            orderInit.completedAt = null;
        }
        if (typeof orderInit.orderedOnPlatform === "undefined") {
            orderInit.orderedOnPlatform = null;
        }
        orderInit.promotionState = [];
        orderInit.serviceType = "delivery";
        orderInit.state = "NEW";
        cb();
    },
    async afterCreate(order, cb) {
        /**
         * It was decided to add ORDER_INIT_PRODUCT_ID when creating a cart here to unify the core functionality for marketing.
         * This creates redundancy in the kernel, but keeps core behavior consistent for now.
         *
         *  @setting: ORDER_INIT_PRODUCT_ID - Adds a dish to the cart that the user cannot remove, he can only modify it
         */
        await Order.log({ id: order.id }, "info", "core", "Order created", { shortId: order.shortId });
        const ORDER_INIT_PRODUCT_ID = await Settings.get("ORDER_INIT_PRODUCT_ID");
        if (ORDER_INIT_PRODUCT_ID) {
            const ORDER_INIT_PRODUCT = (await Dish.find({ where: { or: [{ id: ORDER_INIT_PRODUCT_ID }, { rmsId: ORDER_INIT_PRODUCT_ID }] } }).limit(1))[0];
            if (ORDER_INIT_PRODUCT !== undefined) {
                await Order.addDish({ id: order.id }, ORDER_INIT_PRODUCT, 1, [], "", "core");
                await Order.log({ id: order.id }, "debug", "core", "Init product added", { productId: ORDER_INIT_PRODUCT_ID });
            }
        }
        Order.emitAndLogDetached({ id: order.id }, "core:order-after-create", order);
        cb();
    },
    beforeUpdate(values, cb) {
        delete values.logs;
        cb();
    },
    async afterUpdate(order, cb) {
        Order.emitAndLogDetached({ id: order.id }, "core:order-after-update", order);
        cb();
    },
    /** Add a dish into order */
    async addDish(criteria, dish, amount, modifiers, comment, 
    /**
     * user - added manually by human
     * promotion - cleaned in each calculated promotion
     * core - is reserved for
     * custom - custom integration can process it
     */
    addedBy, replace, orderDishId) {
        await emitter.emit.apply(emitter, ["core:order-before-add-dish", ...arguments]);
        // TODO: when user add some dish to PAYMENT || ORDER cart state, need just make new cart clone
        let dishObj;
        if (!addedBy)
            addedBy = "user";
        if (typeof dish === "string") {
            dishObj = (await Dish.find({ id: dish }).limit(1))[0];
            if (!dishObj) {
                throw { body: `Dish with id ${dish} not found`, code: 2 };
            }
        }
        else {
            dishObj = dish;
        }
        if (amount < 0)
            throw `Amount is subzero [${amount}]`;
        // A deleted dish is out of the catalog: nobody puts it into a basket, a promotion included.
        // `enable` is another switch and says nothing of it — a sync marks a dish deleted and
        // leaves it switched on, as the hook of a box does to a variant it drops.
        if (dishObj.isDeleted) {
            throw productRefusal("DISH_UNAVAILABLE", dishObj);
        }
        // A dish with variants is a wrapper: a basket takes one of its variants, and the price of
        // the box is never read.
        if (dishObj.variants) {
            throw new Error(`Dish [${dishObj.id}] has variants and is not sold itself`);
        }
        // A variant is sold while its box is: the box is what the menu shows and what gets switched
        // off or deleted.
        if (dishObj.parentId && !(0, variants_1.boxSells)(await Dish.findOne({ id: dishObj.parentId }))) {
            throw productRefusal("DISH_UNAVAILABLE", dishObj);
        }
        // The basket reads stock at the point the menu was read at, and asks the same
        // adapter for it. Two answers to "which kitchen" is how a customer ends up
        // adding a product they were shown and cannot have.
        const basket = await Order.findOne(criteria);
        const menuContext = await (await Adapter.get("menu")).resolveContext({ order: basket });
        // A mode that ties the menu to a point, with no point to tie it to, cannot
        // say whether this product is sellable — and must not guess. The default mode
        // never reaches here: it has no such requirement and `code` stays unset.
        if (menuContext.code === "MENU_PLACE_REQUIRED") {
            // Spelled out rather than `emit.apply(emitter, [...arguments])` like its
            // neighbours: that spread is untypeable against the event map and the two
            // calls next to it are already type errors in this file.
            await emitter.emit("core:order-add-dish-reject-no-place", criteria, dish, amount, modifiers, comment, addedBy, replace, orderDishId);
            throw new Error("MENU_PLACE_REQUIRED: choose a delivery address or a pickup point before adding products");
        }
        // The menu hides a product that alone cooks longer than the order will wait,
        // and the basket refuses it by the same rule. Cooking only: the whole
        // promise, road included, is judged at checkout.
        const maxWaitMinutes = menuContext.order?.maxWaitMinutes;
        if (!(0, order_timing_1.productFitsMaxWait)(dishObj, maxWaitMinutes)) {
            throw {
                code: 25,
                error: `DISH_EXCEEDS_MAX_WAIT: ${dishObj.name} cooks up to ${dishObj.cookingTimeMax} min, ` +
                    `the order waits at most ${maxWaitMinutes}`,
            };
        }
        // Asked of the adapter, not of one point: in a routing mode a product is
        // addable if any kitchen the courier could reach has it, and the menu that
        // showed it to the customer used exactly that rule.
        //
        // Stock is per product, not per line: what the basket already holds of it
        // counts against the same balance. A line being replaced is left out — the
        // amount asked for is its new amount.
        const inBasket = basket
            ? (await OrderDish.find({ order: basket.id, dish: dishObj.id }))
                .filter((line) => !(replace && orderDishId !== undefined && String(line.id) === String(orderDishId)))
                .reduce((sum, line) => sum + (Number(line.amount) || 0), 0)
            : 0;
        const availability = await (await Adapter.get("menu")).canAddProduct(dishObj, amount + inBasket, menuContext);
        // Refused in the same words the menu used: the context that hid a stopped
        // product from the storefront is the one asked here, so a product the
        // customer was shown goes in and one they were not shown does not. Core used
        // to accept a stop and let the recount trim it later; that told the customer
        // nothing and left the basket silently short. Without a point (no enabled
        // kitchen at all) stock is unknown and everything is addable.
        if (!availability.available) {
            await emitter.emit.apply(emitter, ["core:order-add-dish-reject-amount", ...arguments]);
            throw productRefusal("DISH_UNAVAILABLE", dishObj, availability.reason === "PRODUCT_NOT_ENOUGH_AT_PLACE" ? availability.balance : 0);
        }
        if (dishObj.modifier) {
            throw new Error(`Dish [${dishObj.id}] is modifier`);
        }
        if (dishObj.enable === false && addedBy === "user") {
            throw productRefusal("DISH_UNAVAILABLE", dishObj);
        }
        if (dishObj.notForSale && addedBy === "user") {
            throw productRefusal("DISH_UNAVAILABLE", dishObj);
        }
        if (process.env.EXPERIMENTAL) {
            const productModifier = new ProductModifier_1.ProductModifier(dishObj.modifiers);
            modifiers = productModifier.fillDefault(modifiers);
            modifiers = productModifier.ensureMinDefaults(modifiers);
            // productModifier.validate(modifiers)
        }
        else {
            /**
             * Add default modifiers in add
             */
            const dishModifiers = dishObj.modifiers ?? [];
            dishModifiers.forEach(group => {
                if (group.childModifiers) {
                    group.childModifiers.forEach(modifier => {
                        if (modifier.defaultAmount) {
                            const modifierIsAdded = modifiers.find(m => m.id === modifier.id);
                            if (!modifierIsAdded) {
                                modifiers.push({
                                    id: modifier.id,
                                    amount: modifier.defaultAmount,
                                    rmsId: modifier.rmsId
                                });
                            }
                        }
                    });
                }
            });
        }
        // The modifiers, defaults included, are the kitchen's products too, and are
        // counted over the whole basket like the product above: what other lines
        // already take of a modifier counts against its stock.
        if (modifiers?.length) {
            const used = new Map();
            const otherLines = basket ? await OrderDish.find({ order: basket.id }) : [];
            for (const line of otherLines) {
                if (replace && orderDishId !== undefined && String(line.id) === String(orderDishId))
                    continue;
                for (const taken of (line.modifiers ?? [])) {
                    used.set(taken.id, (used.get(taken.id) ?? 0) + (Number(taken.amount) || 0) * (Number(line.amount) || 0));
                }
            }
            if (await unitsModifiersAllow(modifiers, menuContext, used) < amount) {
                await emitter.emit.apply(emitter, ["core:order-add-dish-reject-amount", ...arguments]);
                throw productRefusal("MODIFIERS_UNAVAILABLE", dishObj);
            }
        }
        let order = await Order.findOne(criteria).populate("dishes");
        // What an installation requires before a basket may start, asked on every
        // product and not once in `doCart`: a storefront that sets the address first
        // moves the order to CART through `orderUpdate`, and `doCart` never runs.
        await checkInitializationFields(order);
        await Order.log({ id: order.id }, "info", "core", `addDish: ${dishObj.name}`, { dishId: dishObj.id, amount, addedBy, modifiersCount: modifiers?.length || 0 });
        if (order.state === "NEW") {
            order = await Order.doCart({ id: order.id });
        }
        if (order.dishes && Array.isArray(order.dishes) && order.dishes.length > 99)
            throw "99 max dishes amount";
        if (Order.isOrderedState(order.state))
            throw `order with orderId ${order.id} in state ${order.state}`;
        if (modifiers && modifiers.length) {
            modifiers.forEach((m) => {
                if (m.amount === undefined)
                    m.amount = 1;
            });
        }
        else {
            modifiers = [];
        }
        /**
         * @setting: ONLY_CONCEPTS_DISHES - Prevents ordering from origin concept
         */
        const ONLY_CONCEPTS_DISHES = await Settings.get('ONLY_CONCEPTS_DISHES');
        if (ONLY_CONCEPTS_DISHES && dishObj.concept === 'origin') {
            throw { body: `Dish ${dishObj.name} (${dishObj.id}) from [${dishObj.concept}] concept, but ONLY_CONCEPTS_DISHES setting is: ${ONLY_CONCEPTS_DISHES}`, code: 1 };
        }
        /**
        * @setting: CORE_SEPARATE_CONCEPTS_ORDERS - Prevents ordering in the same cart from different concepts
        */
        const SEPARATE_CONCEPTS_ORDERS = await Settings.get('SEPARATE_CONCEPTS_ORDERS');
        if (SEPARATE_CONCEPTS_ORDERS && order.concept.length && !order.concept.includes(dishObj.concept)) {
            throw { body: `Dish ${dishObj.name} not in same concept as cart`, code: 1 };
        }
        else if (SEPARATE_CONCEPTS_ORDERS && order.dishes.length === 0) {
            //await Order.update({ id: order.id }, { concept: dishObj.concept })
        }
        let orderDish;
        // auto replace and increase amount if same dishes without modifiers
        if (!replace && (!modifiers || (modifiers && modifiers.length === 0))) {
            let sameOrderDishArray = await OrderDish.find({
                order: order.id,
                dish: dishObj.id,
            });
            for (let sameOrderDish of sameOrderDishArray) {
                if (sameOrderDish && sameOrderDish.modifiers && sameOrderDish.modifiers.length === 0) {
                    orderDishId = Number(sameOrderDish.id);
                    amount = amount + sameOrderDish.amount;
                    replace = true;
                    break;
                }
            }
        }
        const results = await Order.emitAndLog({ id: order.id }, "core:add-product-before-write", order, dishObj, 15 * 1000);
        const resultsCount = results.length;
        const successCount = results.filter((r) => r.state === "success").length;
        if (resultsCount !== successCount) {
            return;
        }
        // Ensure CART state (and cancel any pending payment) BEFORE writing dishes,
        // so a failed cancellation doesn't leave the basket modified while the
        // payment link is still live in the gateway.
        await Order.next(order.id, "CART");
        if (replace) {
            orderDish = (await OrderDish.update({ id: orderDishId }, {
                dish: dishObj.id,
                parentDish: dishObj.parentId ?? null,
                order: order.id,
                amount: amount,
                modifiers: modifiers,
                comment: comment,
                addedBy: addedBy
            }).fetch())[0];
        }
        else {
            orderDish = await OrderDish.create({
                dish: dishObj.id,
                parentDish: dishObj.parentId ?? null,
                order: order.id,
                amount: amount,
                modifiers: modifiers,
                comment: comment,
                addedBy: addedBy
            }).fetch();
        }
        await emitter.emit.apply(emitter, ["core:order-after-add-dish", orderDish, ...arguments]);
        try {
            await Order.countCart({ id: order.id }, addedBy === "promotion");
        }
        catch (error) {
            sails.log.error(error);
            await Order.log({ id: order.id }, "error", "core", "addDish: countCart failed", { state: order.state, error: error?.message || error });
            throw error;
        }
    },
    //** Delete dish from order */
    async removeDish(criteria, dish, amount, stack) {
        await emitter.emit.apply(emitter, ["core:order-before-remove-dish", ...arguments]);
        const order = await Order.findOne(criteria).populate("dishes");
        await Order.log({ id: order.id }, "info", "core", `removeDish: orderDishId=${dish.id}`, { amount, stack });
        if (Order.isOrderedState(order.state))
            throw `order with orderId ${order.id} in state ${order.state}`;
        let orderDish;
        if (stack) {
            amount = 1;
            orderDish = await OrderDish.findOne({
                where: { order: order.id, dish: dish.dish },
                sort: "createdAt ASC",
            }).populate("dish");
        }
        else {
            orderDish = await OrderDish.findOne({
                order: order.id,
                id: dish.id,
            }).populate("dish");
        }
        if (!orderDish) {
            await emitter.emit.apply(emitter, ["core:order-remove-dish-reject-no-orderdish", ...arguments]);
            throw {
                body: `OrderDish with id ${dish.id} in order with id ${order.id} not found`,
                code: 1,
            };
        }
        // Ensure CART state (and cancel any pending payment) BEFORE writing dishes.
        await Order.next(order.id, "CART");
        orderDish.amount -= amount;
        if (orderDish.amount > 0) {
            await OrderDish.update({ id: orderDish.id }, { amount: orderDish.amount }).fetch();
        }
        else {
            await OrderDish.destroy({ id: orderDish.id }).fetch();
        }
        const countedBasket = await Order.countCart({ id: order.id });
        await emitter.emit.apply(emitter, ["core:order-after-remove-dish", countedBasket, ...arguments]);
    },
    async setCount(criteria, dish, amount) {
        await emitter.emit.apply(emitter, ["core:order-before-set-count", ...arguments]);
        const _dish = dish.dish;
        // Zero is a removal — the line is destroyed below — and asking for nothing is
        // always satisfiable. Running it past availability would leave a customer
        // unable to take a stopped product back out of the basket.
        //
        // Asked of the menu adapter with the order's own context, as `addDish` asks:
        // a count the basket would accept at one point and refuse at another is how
        // a customer ends up able to add a product and not to add one more.
        // Other lines of the same product count against the same balance.
        if (amount > 0) {
            const menuAdapter = await Adapter.get("menu");
            const basket = await Order.findOne(criteria);
            const productId = typeof _dish === "string" ? _dish : _dish?.id;
            const otherLines = basket
                ? (await OrderDish.find({ order: basket.id, dish: productId }))
                    .filter((line) => String(line.id) !== String(dish.id))
                    .reduce((sum, line) => sum + (Number(line.amount) || 0), 0)
                : 0;
            const _availability = await menuAdapter.canAddProduct(_dish, amount + otherLines, await menuAdapter.resolveContext({ order: basket }));
            if (!_availability.available) {
                await emitter.emit.apply(emitter, ["core:order-set-count-reject-amount", ...arguments]);
                throw productRefusal("DISH_UNAVAILABLE", { id: productId, name: typeof _dish === "string" ? undefined : _dish?.name }, _availability.reason === "PRODUCT_NOT_ENOUGH_AT_PLACE" ? _availability.balance : 0);
            }
        }
        const order = await Order.findOne(criteria).populate("dishes");
        await Order.log({ id: order.id }, "info", "core", `setCount: orderDishId=${dish.id}, amount=${amount}`);
        if (Order.isOrderedState(order.state))
            throw `order with orderId ${order.id} in state ${order.state}`;
        const orderDishes = await OrderDish.find({ order: order.id }).populate("dish");
        const get = orderDishes.find((item) => item.id === dish.id);
        if (get) {
            // Ensure CART state (and cancel any pending payment) BEFORE writing dishes.
            await Order.next(order.id, "CART");
            get.amount = amount;
            if (get.amount > 0) {
                await OrderDish.update({ id: get.id }, { amount: get.amount }).fetch();
            }
            else {
                await OrderDish.destroy({ id: get.id }).fetch();
                sails.log.info("destroy", get.id);
            }
            const resultOrder = await Order.countCart({ id: order.id });
            Order.update({ id: order.id }, order).fetch();
            await emitter.emit.apply(emitter, ["core:order-after-set-count", resultOrder, ...arguments]);
        }
        else {
            await emitter.emit.apply(emitter, ["core:order-set-count-reject-no-orderdish", ...arguments]);
            throw { body: `OrderDish dish id ${dish.id} not found`, code: 2 };
        }
    },
    async setComment(criteria, dish, comment) {
        await emitter.emit.apply(emitter, ["core:order-before-set-comment", ...arguments]);
        const order = await Order.findOne(criteria).populate("dishes");
        // Comment is editable only while the order is still in pre-order phase
        // (CART/CHECKOUT/PAYMENT). Once placed (ORDER+) or finalized (DONE/REJECT)
        // the comment is frozen — kitchen/RMS already saw it.
        if (!["CART", "CHECKOUT", "PAYMENT"].includes(order.state || "")) {
            throw `order with orderId ${order.id} in state ${order.state} — comment is no longer editable`;
        }
        const orderDish = await OrderDish.findOne({
            order: order.id,
            id: dish.id,
        }).populate("dish");
        if (orderDish) {
            await OrderDish.update({ id: orderDish.id }, { comment: comment }).fetch();
            await emitter.emit.apply(emitter, ["core:order-after-set-comment", ...arguments]);
        }
        else {
            await emitter.emit.apply(emitter, ["core:order-set-comment-reject-no-orderdish", ...arguments]);
            throw { body: `OrderDish with id ${dish.id} not found`, code: 1 };
        }
    },
    /**
     * Clone dishes in new order
     * @param source Order findOne criteria
     * @returns new order
     */
    async clone(source) {
        // Find the original order by ID
        const originalOrder = await Order.findOne(source).populate("dishes");
        // Check if the original order exists
        if (!originalOrder) {
            throw new Error(`Order with ID ${originalOrder.id} not found.`);
        }
        const newOrder = await Order.create({}).fetch();
        // Clone the order dishes from the original order to the new order
        const originalOrderDishes = originalOrder.dishes;
        // Iterate through the original order dishes and add them to the new order
        for (const originalOrderDish of originalOrderDishes) {
            if (originalOrderDish.addedBy !== "user")
                continue;
            // Assuming you have an addDish method that takes an order ID and a dish object as parameters
            await Order.addDish({ id: newOrder.id }, originalOrderDish.dish, originalOrderDish.amount, originalOrderDish.modifiers, null, "user");
        }
        await Order.log({ id: newOrder.id }, "info", "core", `Order cloned from [${originalOrder.id}]`, { sourceOrderId: originalOrder.id, dishesCount: originalOrderDishes.filter(d => d.addedBy === "user").length });
        return newOrder;
    },
    /**
     * A snapshot of the lines of an order for a link ("share the cart" of a storefront): a new order nobody owns with
     * the lines the customer added, copied as they are. No customer, no address, no kitchen and no checks of the menu -
     * the receiver reads it by its shortId and checks the lines against its own menu; `clone` makes a cart to order.
     * @param source Order findOne criteria
     * @returns the snapshot
     */
    async share(source) {
        const original = await Order.findOne(source).populate("dishes");
        if (!original)
            throw new Error(`Order [${JSON.stringify(source)}] not found`);
        const snapshot = await Order.create({}).fetch();
        for (const line of original.dishes) {
            if (line.addedBy !== "user")
                continue;
            await OrderDish.create({
                dish: line.dish,
                parentDish: line.parentDish,
                order: snapshot.id,
                amount: line.amount,
                modifiers: line.modifiers,
                comment: line.comment,
                addedBy: "user",
            }).fetch();
        }
        await Order.log({ id: snapshot.id }, "info", "core", `Order shared from [${original.id}]`, { sourceOrderId: original.id });
        return snapshot;
    },
    /**
     * Set how the customer gets the food. Use this method to change `serviceType`.
     * @param criteria
     * @param serviceType
     */
    async setServiceType(criteria, serviceType) {
        sails.log.silly("Order > setServiceType >", serviceType);
        if (!exports.SERVICE_TYPES.includes(serviceType))
            throw `unknown serviceType ${serviceType}`;
        const order = await Order.findOne(criteria);
        if (Order.isOrderedState(order.state))
            throw `order with orderId ${order.id} in state ${order.state}`;
        return (await Order.update(criteria, { serviceType }).fetch())[0];
    },
    ////////////////////////////////////////////////////////////////////////////////////
    // TODO: rewrite for OrderId instead criteria FOR ALL MODELS because is not batch check
    async check(criteria, customer, serviceType, address, paymentMethodId, userId, spendBonus, orderedOnPlatform) {
        try {
            let order = await Order.findOne(criteria);
            await Order.log({ id: order.id }, "info", "core", "check: started", { serviceType, paymentMethodId, hasCustomer: !!customer, hasAddress: !!address });
            if (typeof orderedOnPlatform !== "undefined") {
                // Normalize the order source through the SalesChannel registry. Backward
                // compatible: keeps the same string and only warns on an unknown channel
                // (never throws) — see SalesChannel.normalizePlatform / sales-channels-research.md.
                order.orderedOnPlatform = await SalesChannel.normalizePlatform(orderedOnPlatform);
            }
            // CHECKING
            // Check order empty
            if (order.dishesCount === 0) {
                throw {
                    code: 13,
                    error: "order is empty",
                };
            }
            /**
             * A cart of an account is checked out by that account only. The device keeps its cart
             * across a logout, so without this the next one to log in on it (or a guest) ordered for the
             * previous account: the order went to its history, the bonuses off its balance.
             */
            if (order.user && order.user !== userId) {
                await Order.log({ id: order.id }, "warn", "core", "check: rejected, the cart belongs to another user", { owner: order.user, userId: userId ?? null });
                throw {
                    code: 27,
                    error: "the cart belongs to another user",
                };
            }
            /**
             * @setting: REQUIRE_AUTH_FOR_CART - a guest fills a cart, an account orders it.
             *
             * The one barrier, here at checkout where every integration passes: a guest's cart becomes
             * the account's below once its owner has logged in, so the dishes picked before the login
             * are not lost. The storefront opens the login before the cart page
             * (`restrictions.requireAuthForCart`). A cart of an account has passed the check above with
             * that account's session, so the session is what is asked.
             *
             * Code 20: 0–19 are taken, and 3 is "customer.name is invalid" of checkCustomerInfo.
             */
            if (!userId && await AuthService_1.default.cartRequiresAuth()) {
                await Order.log({ id: order.id }, "warn", "core", "check: rejected, authorization required", {});
                throw {
                    code: 20,
                    error: "authorization required",
                };
            }
            if (await Maintenance.getActiveMaintenance() !== undefined)
                throw { code: 31, error: "Currently site is off" };
            if (Order.isOrderedState(order.state))
                throw `order with orderId ${order.id} in state ${order.state}`;
            if (order.promotionUnorderable === true)
                throw { code: 32, error: "Order not possible for order by promotion" };
            //const order: OrderRecord = await Order.findOne(criteria);
            if (order.paid) {
                sails.log.error("CART > Check > error", order.id, "order is paid");
                throw {
                    code: 12,
                    error: "order is paid",
                };
            }
            /**
             *  // TODO:  Perhaps you need to add a lifetime for a check for a check (make a globally the concept of an audit of the Intelligence system if it is less than a check version, then you need to go through the check again)
             */
            Order.emitAndLogDetached({ id: order.id }, "core:order-before-check", order, customer, serviceType, address);
            sails.log.silly(`Order > check > before check > ${JSON.stringify(customer)} ${serviceType} ${JSON.stringify(address)} ${paymentMethodId}`);
            // Start checking
            await Order.next(order.id, "CART");
            if (customer) {
                await checkCustomerInfo(customer);
                order.customer = { ...customer };
            }
            else {
                if (order.customer === null) {
                    throw {
                        code: 2,
                        error: "customer is required",
                    };
                }
            }
            // the cart's own account or none yet: a guest cart becomes the checking account's
            order.user = userId;
            // Settled before the date checks, because `checkDate` asks the point
            // whether it is open and that question only exists for pickup and dine-in.
            if (serviceType) {
                if (!exports.SERVICE_TYPES.includes(serviceType)) {
                    throw `unknown serviceType ${serviceType}`;
                }
                order.serviceType = serviceType;
            }
            await checkDate(order);
            await checkMultiKitchenSupport(order);
            if (paymentMethodId) {
                await checkPaymentMethod(paymentMethodId);
                order.paymentMethod = paymentMethodId;
                order.paymentMethodTitle = (await PaymentMethod.findOne({ id: paymentMethodId })).title;
                order.isPaymentPromise = await PaymentMethod.isPaymentPromise(paymentMethodId);
            }
            let softDeliveryCalculation = true;
            Order.emitAndLogDetached({ id: order.id }, "core:order-service-type", order, customer, order.serviceType, address);
            /** the customer comes to the point, so there is no address to check */
            if (order.serviceType === "delivery") {
                softDeliveryCalculation = await Settings.get("SOFT_DELIVERY_CALCULATION");
                if (address) {
                    // The line an operator and a courier read is rebuilt from the catalog
                    // on every save rather than trusted from the client: the node is the
                    // fact, the string is a rendering of it.
                    const described = await (await Adapter.get("geo")).describe(address);
                    await checkAddress(address, described.selfAddressed, softDeliveryCalculation);
                    order.address = { ...address, formatted: described.formatted };
                }
                else {
                    if (!(0, given_1.isAddressGiven)(order.address) && !softDeliveryCalculation) {
                        throw {
                            code: 5,
                            error: "address is required",
                        };
                    }
                }
            }
            // Custom emitters checks
            const results = await Order.emitAndLog({ id: order.id }, "core:order-check", order, customer, order.serviceType, address, paymentMethodId);
            delete (order.dishes);
            await Order.update({ id: order.id }, { ...order }).fetch();
            ////////////////////
            // CHECKOUT COUNTING
            try {
                order = await Order.countCart({ id: order.id });
            }
            catch (error) {
                sails.log.error("Check countcart error:", error);
                await Order.log({ id: order.id }, "error", "core", "check: countCart failed", { state: order.state, error: error?.message || error });
                throw {
                    code: 14,
                    error: "Problem with counting cart",
                };
            }
            // Who cooks it, asked one last time: the recount above ran the kitchen
            // chain again. An order no kitchen can take is not placed — unless soft
            // calculation hands a delivery to an operator, who finds one. Pickup and
            // dine-in always have one here: `checkPickupPoint` refused a point that
            // does not cook.
            if (!(0, cooking_place_1.primaryCookingPoint)(order) && !(order.serviceType === "delivery" && softDeliveryCalculation)) {
                await Order.log({ id: order.id }, "warn", "core", "check: no kitchen can take the order", {
                    serviceType: order.serviceType,
                });
                throw {
                    code: 26,
                    error: "NO_KITCHEN",
                };
            }
            // Soft calculation lets a manager agree the price later; it never covers
            // an installation without a single zone, which cannot price any address.
            if (order.serviceType === "delivery" &&
                order.delivery?.allowed === false &&
                (softDeliveryCalculation === false || order.delivery.notConfigured)) {
                throw {
                    code: 11,
                    error: "Delivery not allowed",
                };
            }
            /**
             *  Bonus spending. Each check states it anew: none asked - none spent, a spending of an earlier check does
             *  not stay on the order. What is spent is what the check counts: the amount asked, at most the program's
             *  coverage of the sum the strategy names, down to the program's decimals - and no more than the program says
             *  the customer has (its adapter keeps the balance; the copy of core is for showing).
             * */
            order.spendBonus = null;
            order.bonusesTotal = 0;
            if (order.user && typeof order.user === "string" && spendBonus?.bonusProgramId && spendBonus.amount > 0) {
                const bonusProgram = await BonusProgram.findOne({ id: spendBonus.bonusProgramId });
                if (!(await Settings.get("ALLOW_BONUS_SPENDING")) || !bonusProgram?.enable) {
                    throw {
                        code: 29,
                        error: "bonus spending is off",
                    };
                }
                // load bonus strategy
                let bonusSpendingStrategy = await Settings.get("BONUS_SPENDING_STRATEGY") ?? 'bonus_from_order_total';
                let amountToDeduct = 0;
                switch (bonusSpendingStrategy) {
                    case 'bonus_from_order_total':
                        amountToDeduct = order.total;
                        break;
                    case 'bonus_from_basket_delivery_discount':
                        amountToDeduct = order.basketTotal + (order.delivery?.cost ?? 0) - order.discountTotal;
                        break;
                    case 'bonus_from_basket_and_delivery':
                        amountToDeduct = order.basketTotal + (order.delivery?.cost ?? 0);
                        break;
                    case 'bonus_from_basket':
                        amountToDeduct = order.basketTotal;
                        break;
                    default:
                        throw `Invalid bonus spending strategy: ${bonusSpendingStrategy}`;
                }
                // the coverage is a share of 0..1, kept so by the program (`BonusProgram.beforeCreate`)
                const counted = decimal_js_1.default.min(new decimal_js_1.default(spendBonus.amount), new decimal_js_1.default(amountToDeduct).mul(bonusProgram.coveragePercentage))
                    .toDecimalPlaces(bonusProgram.decimals ?? 0, decimal_js_1.default.ROUND_DOWN);
                const membership = await UserBonusProgram.findOne({ user: order.user, bonusProgram: bonusProgram.id });
                const balance = membership?.isActive
                    ? new decimal_js_1.default(await (await BonusProgram.getAdapter(bonusProgram.adapter)).getBalance(await User.findOne({ id: order.user }), membership))
                    : new decimal_js_1.default(0);
                if (counted.gt(balance)) {
                    throw {
                        code: 28,
                        error: "not enough bonuses",
                        available: balance.toDecimalPlaces(bonusProgram.decimals ?? 0, decimal_js_1.default.ROUND_DOWN).toNumber(),
                    };
                }
                order.spendBonus = { ...spendBonus, adapter: bonusProgram.adapter, amount: counted.toNumber() };
                order.total = new decimal_js_1.default(order.total).sub(counted).toNumber();
                order.bonusesTotal = counted.toNumber();
            }
            sails.log.silly("Order > check > after wait general emitter", order, results);
            Order.emitAndLogDetached({ id: order.id }, "core:order-after-check-counting", order);
            delete (order.dishes);
            await Order.update({ id: order.id }, { ...order }).fetch();
            // the RMS that cooks it has the last word, on the order as it is counted now
            await checkWithRMS(order);
            /** The check can pass without listeners, because the check itself is minimal
            * has basic checks. And is self-sufficient, but
            * is still set by default so all checks must be passed
            */
            const checkConfig = await Settings.get("EMITTER_CHECKOUT_STRATEGY");
            /**
             * If checkout policy not required then push next
             * default is notRequired === undefined, then skip
             * Because we have RMS adapter who has garaties for order Delivery
             */
            if (!checkConfig || checkConfig === "NOT_REQUIRED") {
                const currentOrder = await Order.findOne({ id: order.id });
                if (currentOrder.state !== "CHECKOUT") {
                    await Order.next(order.id, "CHECKOUT");
                }
                return;
            }
            /** Success in all listeners by default */
            const resultsCount = results.length;
            const successCount = results.filter((r) => r.state === "success").length;
            if (resultsCount === successCount) {
                const currentOrder = await Order.findOne({ id: order.id });
                if (currentOrder.state !== "CHECKOUT") {
                    await Order.next(order.id, "CHECKOUT");
                }
                return;
            }
            // ALL_REQUIRED, and a subscriber did not succeed.
            let error;
            // Find error reason
            results.forEach(result => {
                if (result.state === 'error' && result.error) {
                    sails.log.error(`Order > core:order-check error: ${result.error}`);
                    sails.log.error(result);
                    error = result.error;
                }
            });
            throw {
                code: 0,
                error: `one or more results from core:order-check was not succeed\n last error: ${error}`,
            };
        }
        catch (error) {
            try {
                await Order.log(criteria, "error", "core", "check: failed", { error: error?.message || error });
            }
            catch { }
            sails.log.error("Order > check > error:", {
                error,
                args: {
                    criteria,
                    customer,
                    serviceType,
                    address,
                    paymentMethodId,
                    userId,
                    spendBonus
                }
            });
            throw error;
        }
    },
    ////////////////////////////////////////////////////////////////////////////////////
    /** Basket design*/
    async order(criteria) {
        sails.log.debug("CORE > Order.order() CALLED, criteria:", JSON.stringify(criteria));
        const order = await Order.findOne(criteria);
        sails.log.debug("CORE > Order.order() found order:", order?.id, "state:", order?.state);
        await Order.log({ id: order.id }, "info", "core", "order: placing order", { state: order.state, serviceType: order.serviceType, total: order.total });
        // Check maintenance
        if (await Maintenance.getActiveMaintenance() !== undefined)
            throw `Currently site is off`;
        // TODO: revisit state validation flow here
        if (Order.isOrderedState(order.state)) {
            sails.log.debug("CORE > Order.order() REJECTED: already ordered state:", order.state);
            throw `order with orderId ${order.id} in state ${order.state}`;
        }
        if (order.state === "CART") {
            sails.log.debug("CORE > Order.order() REJECTED: state is CART");
            throw `order with orderId ${order.id} in state CART`;
        }
        // await Order.update({id: order.id}).fetch();
        // TODO: this check is needed
        // if(( order.isPaymentPromise && order.paid) || ( !order.isPaymentPromise && !order.paid) )
        //   return 3
        Order.emitAndLogDetached({ id: order.id }, "core:order-before-order", order);
        sails.log.silly("Order > order > before order >", order.customer, order.serviceType, order.address);
        // One event with the type in it, rather than one event per type: every
        // listener has to branch on the type anyway now that there are three.
        Order.emitAndLogDetached({ id: order.id }, "core:order-order-service-type", order, order.serviceType);
        await orderIt();
        return;
        async function orderIt() {
            if (order.user && typeof order.user !== "undefined" && order.bonusesTotal) {
                // Throw if User does not have bonuses to cover this
                if (!order.spendBonus.adapter) {
                    throw `Order > orderIt: order.spendBonus.adapter not defined order id: '${order.id}'`;
                }
                const bonusProgramAdapter = await BonusProgram.getAdapter(order.spendBonus.adapter);
                let user = null;
                if (typeof order.user === "string") {
                    user = await User.findOne({ id: order.user });
                }
                else {
                    user = order.user;
                }
                const userBonusProgram = await UserBonusProgram.findOne({ user: user.id, bonusProgram: order.spendBonus.bonusProgramId });
                // what the check counted, the amount the total went down by; the order - for a system that ties the spending to it
                const transaction = {
                    isNegative: true,
                    amount: order.bonusesTotal,
                    customData: { orderId: String(order.id) }
                };
                await bonusProgramAdapter.writeTransaction(user, userBonusProgram, transaction);
                // the copy of the balance follows at once, and the user goes out with it (sync never throws)
                await UserBonusProgram.sync(user, order.spendBonus.bonusProgramId);
            }
            // await Order.next(order.id,'ORDER');
            // TODO: move to Order.next() when full transition path is aligned
            let data = {
                orderDate: new Date() + ``,
                state: "ORDER"
            };
            // Stamp the moment the order was actually placed. The kanban board anchors
            // its time window on orderedAt and only falls back to createdAt when this is
            // null — without it, an order checked out from a cart created earlier
            // (e.g. a day-old cart) gets filtered out of the board. Mirrors the
            // transition path in Order.next()/setState.
            if (!order.orderedAt) {
                data.orderedAt = Math.floor(Date.now() / 1000);
            }
            /** ⚠️ If the preservation of the model is caused to NEXT, then there will be an endless cycle */
            sails.log.silly("Order > order > before save order", order);
            // await Order.update({id: order.id}).fetch();
            await Order.update({ id: order.id }, data).fetch();
            // The route is decided here, when the order stops being a basket: its stops are what every
            // point's board selects by (plan C2).
            await (0, order_stops_1.syncOrderStops)({ id: String(order.id) });
            // The order is placed whatever the RMS answers below, so its stock is
            // spent now: an installation without an RMS, or with one that is down,
            // still sells what its kitchens have and no more.
            await decrementLimitedStockByOrder(order.id);
            // The RMS cooks what it is sent: an installation without one places the order here alone (the board of the
            // operator). An RMS that does not take it leaves it placed anyway - the customer has it - and a problem: the
            // operator is told to pass it to the kitchen by hand.
            let rms = null;
            try {
                rms = await Adapter.getRMSAdapter();
            }
            catch { }
            if (rms) {
                try {
                    let orderWithRMS = await rms.createOrder(order);
                    await Order.update({ id: order.id }, {
                        rmsId: orderWithRMS.rmsId,
                        rmsOrderNumber: orderWithRMS.rmsOrderNumber,
                        rmsOrderData: orderWithRMS.rmsOrderData
                    });
                    sails.log.info(`RestoCore > new order with id [${orderWithRMS.shortId}] for [${orderWithRMS.customer.phone.code + orderWithRMS.customer.phone.number}] total: ${orderWithRMS.total} has rmsOrderNumber: ${orderWithRMS.rmsOrderNumber}`);
                    await Order.log({ id: order.id }, "info", "core", "order: RMS order created", { rmsOrderNumber: orderWithRMS.rmsOrderNumber, rmsId: orderWithRMS.rmsId });
                }
                catch (error) {
                    // RMS adapters may throw primitives, not Error instances. Spreading a string (`...error`) turns it into
                    // a char map {"0":"R","1":"M",...}, so primitives are stringified as-is.
                    let errorMessage;
                    if (error === null || typeof error !== "object") {
                        errorMessage = String(error);
                    }
                    else {
                        errorMessage = typeof error.message === "string" ? error.message : '';
                        // If message is empty, try to extract more information
                        if (!errorMessage || errorMessage === '{}') {
                            // Gather all available error properties
                            const errorDetails = {
                                name: error.name,
                                code: error.code,
                                stack: error.stack,
                                ...error
                            };
                            errorMessage = JSON.stringify(errorDetails, null, 2);
                        }
                    }
                    sails.log.error(`RestoCore > orderIt error:`, {
                        code: error?.code,
                        message: errorMessage,
                        name: error?.name,
                        stack: error?.stack,
                        orderId: order.id,
                        orderShortId: order.shortId,
                        fullError: error
                    });
                    await Order.update({ id: order.id }, { rmsErrorCode: error?.code ?? "Error", rmsErrorMessage: errorMessage, problem: true });
                    await Order.log({ id: order.id }, "error", "core", "order: RMS error", { code: error?.code, message: errorMessage });
                    await NotificationManager.sendMessageToDeliveryManager("error", `${await (0, bindLocales_1.coreI18n)("The order did not reach the RMS. Pass it to the kitchen by hand")}: ${order.shortId}, ${errorMessage}`);
                }
            }
            sails.log.debug("CORE > about to emit core:order-after-order, orderId:", order?.id, "emitter events count:", emitter?.events?.length, "subscribers:", emitter?.events?.map(e => `${e.name}[${e.subscribers?.length}]`).join(", "));
            Order.emitAndLogDetached({ id: order.id }, "core:order-after-order", order);
            // Typed customer notification (notifications pipeline); detached, never blocks the order.
            void emitOrderNotificationEvent(order.id, "order_accepted");
            if (order.user) {
                UserOrderHistory.save(order.id);
                // The address of a placed delivery is one of the customer's saved ones from now: an order that is
                // never finished (no RMS or board moves it to DONE) still keeps it. A guest's is kept by doFinalize,
                // which finds or makes their account.
                if (order.serviceType === "delivery" && order.address) {
                    await UserLocation.remember(typeof order.user === "string" ? order.user : order.user.id, order.address);
                }
            }
        }
        /**
         * Takes the sold amount off the operator stock of the kitchen that cooks each
         * line: the line's own `cookingPoint` when a route put it on a stop, else
         * the order's kitchen. An order without a kitchen has nothing to take from.
         *
         * Only `localBalance` is written. `rmsBalance` belongs to the RMS
         * synchronization, which owns that column and rewrites it on every tick, so
         * a limit that exists only in the RMS is left to the RMS. A product without
         * a row is unlimited here and gets no row: nothing was ever limited.
         */
        async function decrementLimitedStockByOrder(orderId) {
            const orderDishes = await OrderDish.find({ order: orderId });
            if (!orderDishes.length)
                return;
            const orderKitchen = (0, cooking_place_1.primaryCookingPoint)(await Order.findOne({ id: orderId }));
            /** place -> dish -> amount */
            const amounts = new Map();
            for (const orderDish of orderDishes) {
                if (!orderDish?.dish || !orderDish?.amount || orderDish.amount <= 0)
                    continue;
                const placeId = (0, cooking_place_1.toPlaceId)(orderDish.cookingPoint) ?? orderKitchen;
                if (!placeId)
                    continue;
                const byDish = amounts.get(placeId) ?? new Map();
                const take = (dishId, amount) => byDish.set(dishId, (byDish.get(dishId) ?? 0) + amount);
                take(String(orderDish.dish), orderDish.amount);
                // Its modifiers are sold with it, from the same kitchen.
                for (const modifier of (orderDish.modifiers ?? [])) {
                    const perUnit = Number(modifier.amount) || 0;
                    if (perUnit > 0)
                        take(String(modifier.id), perUnit * orderDish.amount);
                }
                amounts.set(placeId, byDish);
            }
            for (const [placeId, byDish] of amounts) {
                const rows = await DishPlace.find({ where: { place: placeId, dish: { in: Array.from(byDish.keys()) } } });
                for (const row of rows) {
                    const deductedAmount = byDish.get(String(row.dish)) ?? 0;
                    if (deductedAmount <= 0)
                        continue;
                    // -1 and null mean "no limit from this source"; only a finite operator
                    // stock can be spent.
                    if (typeof row.localBalance !== "number" || row.localBalance < 0)
                        continue;
                    const nextBalance = Math.max(0, row.localBalance - deductedAmount);
                    if (nextBalance === row.localBalance)
                        continue;
                    await DishPlace.upsertForPlace(String(row.dish), placeId, { localBalance: nextBalance });
                    await Order.log({ id: orderId }, "info", "core", "order: stock deducted", {
                        dishId: String(row.dish),
                        placeId,
                        deductedAmount,
                        balanceBefore: row.localBalance,
                        balanceAfter: nextBalance
                    });
                }
            }
        }
    },
    /**
     * Cancel any pending PaymentDocument attached to this order.
     *
     * Race scenario this protects against:
     *   1. user clicks "pay" → order goes CHECKOUT, PaymentDocument is created,
     *      user is redirected to the external payment gateway (e.g. YooKassa).
     *   2. user comes back (other tab / browser back) and edits the basket.
     *   3. gateway callback arrives later for an order whose total/contents have changed,
     *      which is unsafe — the user paid for one basket, we'd ship another.
     *
     * Calling this before any basket-mutating operation invalidates the outstanding
     * payment link so the only way forward is to register a new payment matching
     * the new basket. If there is no pending PaymentDocument, this is a no-op.
     *
     * A gateway that cannot cancel does not lock the basket: the document is
     * superseded instead, and if it still gets paid the operator is alerted
     * (PaymentDocument.invalidate, Order.doPaidSuperseded). It throws when a pending
     * payment turns out to be already paid — callers MUST abort the basket mutation
     * then (see addDish/removeDish/etc.): the order is being placed with the paid basket.
     */
    async cancelOrderPayment(criteria) {
        const order = await Order.findOne(criteria);
        if (!order)
            return;
        const pendingDocs = await PaymentDocument.find({
            originModel: "order",
            originModelId: order.id,
            paid: false,
            status: ["NEW", "REGISTERED"],
            supersededAt: null,
        });
        if (!pendingDocs.length)
            return;
        for (const pd of pendingDocs) {
            sails.log.debug(`Order > cancelOrderPayment: cancelling PaymentDocument ${pd.id} for order ${order.id} (status=${pd.status})`);
            await Order.log({ id: order.id }, "info", "core", "payment: cancelling pending document due to basket change", {
                paymentDocumentId: pd.id,
                status: pd.status,
                amount: pd.amount,
            });
            const result = await PaymentDocument.invalidate({ id: pd.id });
            if (result === "PAID") {
                await Order.log({ id: order.id }, "warn", "core", "payment: pending document is already paid, basket change aborted", {
                    paymentDocumentId: pd.id,
                });
                throw new Error(`Order ${order.id}: payment ${pd.id} is already paid — cart is frozen`);
            }
            if (result === "SUPERSEDED") {
                await Order.log({ id: order.id }, "warn", "core", "payment: gateway did not cancel, document superseded", {
                    paymentDocumentId: pd.id,
                    externalId: pd.externalId,
                });
            }
        }
    },
    async payment(criteria) {
        const order = await Order.findOne(criteria);
        if (order.state !== "CHECKOUT")
            throw `order with orderId ${order.id} in state ${order.state} but need CHECKOUT`;
        let paymentResponse;
        let comment = "";
        let backLinkSuccess = (await Settings.get("FRONTEND_ORDER_PAGE")) + order.shortId;
        let backLinkFail = await Settings.get("FRONTEND_CHECKOUT_PAGE");
        let paymentMethodId = await order.paymentMethod;
        sails.log.silly("Order > payment > before payment register", order);
        let params = {
            backLinkSuccess: backLinkSuccess,
            backLinkFail: backLinkFail,
            comment: comment,
        };
        await Order.countCart({ id: order.id });
        await Order.log({ id: order.id }, "info", "core", "payment: registering", { total: order.total, paymentMethodId });
        await Order.emitAndLog({ id: order.id }, "core:order-payment", order, params);
        sails.log.silly("Order > payment > order before register:", order);
        try {
            paymentResponse = await PaymentDocument.register(order.id, "order", order.total, paymentMethodId, params.backLinkSuccess, params.backLinkFail, params.comment, order);
        }
        catch (e) {
            // Nothing was registered, so there is nothing to wait for: the order stays
            // at checkout and the caller hears why.
            sails.log.error("Order > payment: ", e);
            await Order.log({ id: order.id }, "error", "core", "payment: register failed", { error: e?.message || e });
            // Stay in CHECKOUT: there is no payment link to wait for, the customer can retry
            // the payment or edit the basket right away.
            throw e;
        }
        await Order.next(order.id, "PAYMENT");
        return paymentResponse;
    },
    async clear(criteria) {
        let order = await Order.findOne(criteria);
        if (order.state !== "CART")
            throw `Clear allowed only for CART state`;
        await Order.log({ id: order.id }, "info", "core", "clear: removing all dishes");
        await OrderDish.destroy({ order: order.id }).fetch();
        await Order.next(order.id, "CART");
        await Order.countCart({ id: order.id });
        await emitter.emit.apply(emitter, ["core:order-was-cleared", ...arguments]);
    },
    /**
     * Method for quickly setting a Order tag
     * @experimental
     * @param criteria
     * @param tag
     * @returns
     */
    async tag(criteria, tag) {
        emitter.emit.apply(emitter, ["core:order-set-tag", ...arguments]);
        try {
            let order = await Order.findOne(criteria);
            if (order.state !== "CART") {
                throw new Error(`Clear allowed only for CART state`);
            }
            return await Order.updateOne({ id: order.id }, { tag: tag }).fetch();
        }
        catch (error) {
            sails.log.error('Error tagging order:', error);
            try {
                await Order.log(criteria, "error", "core", "setTag: failed", { error: error?.message || error });
            }
            catch { }
        }
    },
    async setCustomData(criteria, customData) {
        await emitter.emit.apply(emitter, ["core:order-set-custom-data", ...arguments]);
        let order = await Order.findOne(criteria);
        customData = { ...order.customData, ...customData };
        await Order.updateOne({ id: order.id }, { customData });
    },
    async paymentMethodId(criteria) {
        let populatedOrder = (await Order.find(criteria).populate("paymentMethod"))[0];
        let paymentMethod = populatedOrder.paymentMethod;
        return paymentMethod.id;
    },
    /**  given populated Order instance by criteria*/
    async populate(criteria) {
        let fullOrder;
        try {
            fullOrder = await Order.findOne(criteria)
                .populate("dishes")
                .populate('paymentMethod').populate('user').populate('pickupPoint');
            if (!fullOrder)
                throw `order by criteria: ${criteria},  not found`;
            const orderDishes = await OrderDish.find({ order: fullOrder.id }).populate("dish").sort("createdAt");
            // Modifier stock is read where the menu is: resolved once for the basket.
            const menuContext = await (await Adapter.get("menu")).resolveContext({ order: fullOrder });
            for (let orderDish of orderDishes) {
                if (!orderDish.dish) {
                    sails.log.error("orderDish", orderDish.id, "has not dish");
                    continue;
                }
                // WHAT? It seems like test of waterline or check orderDishes not in Order?!
                // if (!fullOrder.dishes.filter((d: { id: number; }) => d.id === orderDish.id).length) {
                //   sails.log.error("orderDish", orderDish.id, "not exists in order", order.id);
                //   continue;
                // }
                const _dish = orderDish.dish;
                const dish = await Dish.findOne({
                    id: _dish.id,
                    // the problem is that the cart after the order should still show dishes even deleted ones, for this you need to bake the data.
                    // isDeleted: false,
                })
                    .populate("images")
                    .populate("parentGroup");
                await Dish.getDishModifiers(dish, menuContext);
                orderDish.dish = dish;
                if (orderDish.modifiers !== undefined && Array.isArray(orderDish.modifiers)) {
                    for await (let modifier of orderDish.modifiers) {
                        const whereConditions = [];
                        if (modifier.id) {
                            whereConditions.push({ id: modifier.id });
                        }
                        if (modifier.rmsId) {
                            whereConditions.push({ rmsId: modifier.rmsId });
                        }
                        else {
                            whereConditions.push({ rmsId: modifier.id });
                        }
                        modifier.dish = (await Dish.find({
                            where: { or: whereConditions },
                        }).limit(1))[0];
                        if (!modifier.dish) {
                            sails.log.error(`Order > populate > modifier.dish not found`, JSON.stringify(modifier));
                        }
                    }
                }
                else {
                    throw `orderDish.modifiers not iterable orderDish: ${JSON.stringify(orderDish.modifiers, undefined, 2)}`;
                }
            }
            fullOrder.dishes = orderDishes;
            // TODO: refactor descr in method was writed
            // fullOrder.orderDateLimit = "await getOrderDateLimit()";
            // fullOrder.orderId = fullOrder.id;
        }
        catch (e) {
            sails.log.error("CART > fullOrder error", e);
            try {
                await Order.log(criteria, "error", "core", "populate: fullOrder error", { error: e?.message || e });
            }
            catch { }
        }
        const hash = OrderHelper_1.OrderHelper.orderHash(fullOrder);
        // TODO: test "nonce should be update after countcart change"
        let nonce = 0;
        if (fullOrder.hash !== hash) {
            if (typeof fullOrder.nonce === 'number' && isFinite(fullOrder.nonce)) {
                nonce = fullOrder.nonce + 1;
            }
            await Order.update({ id: fullOrder.id }, { hash: hash, nonce: nonce });
        }
        return { ...fullOrder };
    },
    /**
     * Method for calculating the basket. This is called every time the cart changes.
     * @param criteria OrderId
     * @param isPromoting If you use countCart inside a promo, then you should indicate this is `true`. Also, you should set the isPromoting state in the model
     * @returns Order
     */
    async countCart(criteria, isPromoting = false) {
        const criteriaOrderId = criteria?.id;
        try {
            let order = await Order.findOne(criteria);
            await Order.log({ id: order.id }, "debug", "core", "countCart: started", { state: order.state, isPromoting });
            if (order.isPromoting !== isPromoting) {
                let err = `CountCart: The order status does not match the passed parameters order.isPromoting [${order.isPromoting}], attribute [${isPromoting}], check your promotions`;
                sails.log.error(err);
                throw new Error(err);
            }
            if (["DONE", "REJECT"].includes(order.state))
                throw `Order with orderId ${order.id} - was finished (${order.state})`;
            /**
             *  // TODO: If countCart from payment or other changes from payment it should cancel all payment request
             */
            if (!["CART", "CHECKOUT", "PAYMENT"].includes(order.state))
                throw `Order with orderId ${order.id} - not can calculated from current state: (${order.state})`;
            // A basket keeps no time that has already passed: the storefront asks for a new one
            await dropPastDate(order);
            const orderDishes = await OrderDish.find({ order: order.id }).populate("dish");
            if (!orderDishes)
                return order;
            /**
             * Which kitchen cooks this order, before anything is counted at it.
             *
             * Deliberately ahead of the basket loop rather than after the delivery
             * calculation: the loop is what drops products the kitchen has stopped, and
             * running it against the previous kitchen would leave exactly the item the
             * acceptance criterion says must not survive an address change. Pricing
             * still happens later, because a zone's terms depend on the basket total
             * and the kitchen does not.
             */
            const kitchen = await (0, kitchen_assignment_1.assignOrderCookingPlace)(order);
            // A new kitchen starts the list over: the stops after it were planned
            // around the old one, and the route below plans them again.
            if (kitchen.changed)
                order.cookingPoints = kitchen.placeId ? [kitchen.placeId] : [];
            // `message` describes this recalculation and nothing older: a basket that
            // lost a product says so once, in the response that lost it, and the next
            // recount starts silent. Left alone it would be repeated on every response.
            order.message = "";
            if (kitchen.changed) {
                await Order.log({ id: order.id }, "info", "core", kitchen_assignment_1.KITCHEN_LOG.assigned, {
                    from: kitchen.previousPlaceId,
                    to: kitchen.placeId,
                    strategy: kitchen.resolution.strategy,
                    diagnostics: kitchen.resolution.diagnostics,
                });
            }
            // Where each line is cooked, decided before the basket loop and not after it.
            //
            // The loop is what drops a product its kitchen cannot cook, so it has to
            // already know which kitchen that is. Deciding afterwards means judging
            // every line against the order's primary point and throwing away exactly
            // the lines a route existed to rescue.
            //
            // The menu adapter answers. The built-in ones keep the whole basket on the
            // order's kitchen; a routing module spreads it over the stops of a route.
            const menuAdapter = await Adapter.get("menu");
            const menuContext = await menuAdapter.resolveContext({ order });
            const placement = await menuAdapter.placeLines(order, orderDishes
                .filter((line) => line.dish && typeof line.dish !== "string")
                .map((line) => ({ orderDishId: line.id, dish: line.dish, amount: Number(line.amount) || 1 })), menuContext, kitchen.coordinate);
            if (placement.plan?.code) {
                await Order.log({ id: order.id }, "warn", "core", ROUTE_LOG.refused, {
                    code: placement.plan.code,
                    diagnostics: placement.plan.diagnostics ?? [],
                });
            }
            else if (placement.plan) {
                // Logged whenever a planner answered at all, not only when it produced
                // several stops. "It considered the basket and chose one kitchen" and
                // "nothing ever asked it" are different states, and an operator looking
                // at a single-kitchen order in a routing installation needs to tell them
                // apart.
                await Order.log({ id: order.id }, "info", "core", ROUTE_LOG.planned, {
                    stops: placement.placeIds,
                    totalMinutes: placement.plan.totalMinutes,
                    diagnostics: placement.plan.diagnostics ?? [],
                });
            }
            // The boxes of the variants in the basket, read once for the loop below.
            const boxIds = [...new Set(orderDishes.map((line) => line.dish?.parentId).filter(Boolean))];
            const boxes = new Map((boxIds.length ? await Dish.find({ id: boxIds }) : []).map((box) => [box.id, box]));
            /** Products this recalculation dropped because nothing is left of them. */
            const droppedProducts = [];
            /** Those of them whose line moved to another kitchen. */
            const stoppedByNewKitchen = [];
            /**
             * The customer's products this recalculation took away, whole or in part, by product: told to the device of the
             * order after the count (`send-message` below). A promotion's lines come and go with the promotion and are not the
             * customer's to be told about.
             */
            const lost = new Map();
            const lose = (line, dish, amount) => {
                if (line.addedBy !== "user" || !dish?.id || !(amount > 0))
                    return;
                lost.set(dish.id, { id: dish.id, name: dish.name, amount: (lost.get(dish.id)?.amount ?? 0) + amount });
            };
            Order.emitAndLogDetached({ id: order.id }, "core:order-before-count", order);
            order.isPromoting = isPromoting;
            // const orderDishesClone = {}
            let basketTotal = new decimal_js_1.default(0);
            let dishesCount = 0;
            // let uniqueDishes = orderDishes.length;
            let uniqueDishes = 0;
            let totalWeight = new decimal_js_1.default(0);
            // TODO: clear the order
            const orderDishesForPopulate = [];
            let concepts = [];
            for await (let orderDish of orderDishes) {
                // The product of the line as read, for the customer to be told of it if the line fails below.
                const lineDish = orderDish.dish && typeof orderDish.dish !== "string" ? orderDish.dish : null;
                try {
                    if (orderDish.dish && typeof orderDish.dish !== "string") {
                        if (orderDish.addedBy === "user" && orderDish.dish.concept) {
                            concepts.push(orderDish.dish.concept);
                        }
                        // Item OrderDish calcualte
                        let itemCost = orderDish.dish.price;
                        let itemWeight = orderDish.dish.weight ?? 0;
                        const dish = orderDish.dish;
                        // Checks that the dish is available for sale
                        if (!dish) {
                            sails.log.error("Dish with id " + orderDish.dish.id + " not found!");
                            Order.emitAndLogDetached({ id: order.id }, "core:order-return-full-order-destroy-orderdish", dish, order);
                            await OrderDish.destroy({ id: orderDish.id }).fetch();
                            continue;
                        }
                        // Switched off or deleted, the dish is not on sale. A variant goes with its box: a
                        // box switched off or deleted sells none of them.
                        if (dish.enable === false || dish.isDeleted || (dish.parentId && !(0, variants_1.boxSells)(boxes.get(dish.parentId)))) {
                            sails.log.warn(`Dish with id ${dish.id} is not on sale and removed from cart.`);
                            await Order.log({ id: order.id }, "info", "core", "countCart: removed a dish that is not on sale", { orderDishId: orderDish.id, dishId: dish.id, dishName: dish.name });
                            lose(orderDish, dish, orderDish.amount);
                            await OrderDish.destroy({ id: orderDish.id }).fetch();
                            continue;
                        }
                        // The dish got variants while it lay in the basket. Its own price is not a price any
                        // more — the recount would read 0 — and the customer is told, as of a product the
                        // kitchen ran out of: which variant to take instead is theirs to choose.
                        if (dish.variants) {
                            droppedProducts.push(dish.name);
                            lose(orderDish, dish, orderDish.amount);
                            await OrderDish.destroy({ id: orderDish.id }).fetch();
                            Order.emitAndLogDetached({ id: order.id }, "core:orderproduct-change-amount", { ...orderDish, amount: 0 });
                            continue;
                        }
                        const placed = placement.byOrderDish.get(orderDish.id);
                        const dishBalance = placed?.availability.balance ?? dish_place_balance_1.UNLIMITED_BALANCE;
                        // The line holds no more units than its product and each of its
                        // modifiers have stock for. Short of a modifier, the line is cut or
                        // dropped like its product, never stripped of it: a pizza without
                        // the cheese asked for is another order.
                        const left = Math.min(dishBalance === dish_place_balance_1.UNLIMITED_BALANCE ? Infinity : Math.max(0, dishBalance), await unitsModifiersAllow(orderDish.modifiers, menuContext));
                        if (left < orderDish.amount) {
                            if (left === 0) {
                                // A line that leaves the basket is always worth telling the
                                // customer about, whatever took it: another kitchen, another city,
                                // or the same kitchen selling out.
                                droppedProducts.push(dish.name);
                                lose(orderDish, dish, orderDish.amount);
                                // The line's kitchen, not the order's: a route that fell apart
                                // when the customer switched to pickup keeps the order's kitchen
                                // and still moves the line off its stop. `null` is the order's.
                                const lineMoved = ((0, cooking_place_1.toPlaceId)(orderDish.cookingPoint) ?? kitchen.previousPlaceId) !== (placed?.placeId ?? kitchen.placeId);
                                if (lineMoved)
                                    stoppedByNewKitchen.push(dish.name);
                                await OrderDish.destroy({ id: orderDish.id }).fetch();
                                Order.emitAndLogDetached({ id: order.id }, "core:orderproduct-change-amount", { ...orderDish, amount: 0 });
                                continue;
                            }
                            // Cut short to what is left; the line keeps its own event.
                            lose(orderDish, dish, orderDish.amount - left);
                            orderDish.amount = left;
                            await OrderDish.update({ id: orderDish.id }, { amount: left }).fetch();
                            Order.emitAndLogDetached({ id: order.id }, "core:orderproduct-change-amount", orderDish);
                            sails.log.debug(`Order with id ${order.id} and  CardDish with id ${orderDish.id} amount was changed!`);
                        }
                        if (dish.notForSale) {
                            sails.log.warn(`Dish with id ${dish.id} is marked as not for sale.`);
                            orderDish.itemTotal = 0;
                            orderDish.itemPrice = 0;
                            orderDish.totalWeight = 0;
                            // Update only scalar columns. Passing the whole populated `orderDish` (its
                            // `dish` is a full record object here) makes Waterline reject the update with
                            // "Could not use specified `dish`. Expecting an id" and the row is left unpriced.
                            await OrderDish.update({ id: orderDish.id }, { itemTotal: 0, itemPrice: 0, totalWeight: 0 }).fetch();
                            continue;
                        }
                        orderDish.itemTotal = 0;
                        orderDish.weight = 0;
                        orderDish.totalWeight = 0;
                        /**
                         * Find modifier dish
                         */
                        if (orderDish.modifiers && Array.isArray(orderDish.modifiers)) {
                            for await (let selectedModifier of orderDish.modifiers) {
                                const whereConditions = [];
                                if (selectedModifier.id) {
                                    whereConditions.push({ id: selectedModifier.id });
                                }
                                if (selectedModifier.rmsId) {
                                    whereConditions.push({ rmsId: selectedModifier.rmsId });
                                }
                                else {
                                    whereConditions.push({ rmsId: selectedModifier.id });
                                }
                                let dishes = await Dish.find({
                                    where: { or: whereConditions },
                                }).limit(2);
                                if (dishes.length > 1 && selectedModifier.groupId) {
                                    dishes = await Dish.find({
                                        where: {
                                            //@ts-ignore todo: move to sequlize
                                            and: [
                                                { or: whereConditions },
                                                { parentGroup: selectedModifier.groupId },
                                            ],
                                        },
                                    }).limit(1);
                                }
                                const old_modifierObj = (await Dish.find({ where: { or: [{ id: selectedModifier.id }, { rmsId: selectedModifier.id }] } }).limit(1))[0];
                                const modifierObj = dishes[0] || old_modifierObj;
                                if (!modifierObj) {
                                    throw "Modifier with id " + selectedModifier.id + " not found!";
                                }
                                // let opts:  any = {}
                                // await emitter.emit("core:order-countcart-before-calc-modifier", modifier, modifierObj, opts);
                                // const modifierCopy = {
                                //   amount: modifier.amount,
                                //   id: modifier.id
                                // }
                                // await emitter.emit('core:order-countcart-before-calc-modifier', modifierCopy, modifierObj);
                                /** // TODO:
                                 * Initial modification checking logic, now it's ugly.
                                 * Needed review architecture modifiers to keep it in model.
                                 * Also all checks modifiers need process in current loop thread. Currently we not have access to modifer options
                                 * Here by opts we can pass options for modifiers
                                 */
                                // Find original obj modifiers
                                let currentModifier = null;
                                dish.modifiers.forEach((originGroupModifiers) => {
                                    // this block is not used
                                    if (originGroupModifiers.childModifiers) {
                                        originGroupModifiers.childModifiers.forEach((originChildModifier) => {
                                            if (selectedModifier.dish && selectedModifier.dish.rmsId !== undefined) {
                                                if (selectedModifier.dish.rmsId === originChildModifier.id /** is rmsId*/) {
                                                    currentModifier = originChildModifier;
                                                }
                                            }
                                            else {
                                                sails.log.debug(`countCart can't assign currentModifier: rmsId not defined in selectedModifier ${JSON.stringify(selectedModifier)}`);
                                            }
                                        });
                                    }
                                });
                                if (!currentModifier) {
                                    sails.log.error(`Order with id [${order.id}] has unknown modifier [${selectedModifier.id}]`);
                                }
                                if (currentModifier && currentModifier.freeOfChargeAmount && typeof currentModifier.freeOfChargeAmount === "number" && currentModifier.freeOfChargeAmount > 0) {
                                    const freeAmountCost = new decimal_js_1.default(currentModifier.freeOfChargeAmount).times(modifierObj.price).toNumber();
                                    const modifierCost = new decimal_js_1.default(selectedModifier.amount).times(modifierObj.price).minus(freeAmountCost).toNumber();
                                    itemCost = new decimal_js_1.default(itemCost).plus(modifierCost).toNumber();
                                }
                                else {
                                    const modifierCost = new decimal_js_1.default(selectedModifier.amount).times(modifierObj.price).toNumber();
                                    itemCost = new decimal_js_1.default(itemCost).plus(modifierCost).toNumber();
                                }
                                // TODO: discountPrice && freeAmount
                                // // FreeAmount modifier support
                                // if (opts.freeAmount && typeof opts.freeAmount === "number") {
                                //   if (opts.freeAmount < selectedModifier.amount) {
                                //     let freePrice = new Decimal(modifierObj.price).times(opts.freeAmount)
                                //     orderDish.itemTotal = new Decimal(orderDish.itemTotal).minus(freePrice).toNumber();
                                //   } else {
                                //     // If more just calc
                                //     let freePrice = new Decimal(modifierObj.price).times(selectedModifier.amount)
                                //     orderDish.itemTotal = new Decimal(orderDish.itemTotal).minus(freePrice).toNumber();
                                //   }
                                // }
                                if (!Number(itemCost))
                                    throw `itemCost is NaN ${JSON.stringify(selectedModifier)}.`;
                                itemWeight = new decimal_js_1.default(itemWeight).plus(modifierObj.weight ?? 0).toNumber();
                            }
                        }
                        orderDish.totalWeight = new decimal_js_1.default(itemWeight).times(orderDish.amount).toNumber();
                        // itemCost => orderDish.itemTotal
                        orderDish.itemTotal = new decimal_js_1.default(itemCost).times(orderDish.amount).toNumber();
                        orderDish.itemPrice = itemCost;
                        orderDish.dish = orderDish.dish.id;
                        await OrderDish.update({ id: orderDish.id }, orderDish).fetch();
                        orderDish.dish = dish;
                        orderDishesForPopulate.push({ ...orderDish });
                    }
                    else {
                        sails.log.error(`OrderDish.dish is string on countcart`);
                    }
                    // TODO: test it
                    if (orderDish.addedBy === "user") {
                        basketTotal = basketTotal.plus(orderDish.itemTotal);
                    }
                    dishesCount += orderDish.amount;
                    uniqueDishes++;
                    totalWeight = totalWeight.plus(orderDish.totalWeight);
                }
                catch (e) {
                    sails.log.error("Order > count > iterate orderDish error", e);
                    await Order.log({ id: order.id }, "error", "core", "countCart: orderDish error", { orderDishId: orderDish.id, error: e?.message || e });
                    lose(orderDish, lineDish, orderDish.amount);
                    await OrderDish.destroy({ id: orderDish.id }).fetch();
                    uniqueDishes -= 1;
                    continue;
                }
            }
            if (concepts.length) {
                if (concepts.length > 1) {
                    order.isMixedConcept === true;
                }
                order.concept = [...new Set(concepts)];
            }
            /**
             * Tell the customer when the recount cost them something.
             *
             * Written before promotions run, so a promotion that has something of its
             * own to say still gets the last word: a basket that lost a product is
             * worth one sentence, not a fight over one field.
             */
            if (droppedProducts.length) {
                order.message = sails.__("Some products are not available here and were removed: %s", droppedProducts.join(", "));
                await Order.log({ id: order.id }, "info", "core", kitchen_assignment_1.KITCHEN_LOG.dropped, {
                    placeId: kitchen.placeId,
                    previousPlaceId: kitchen.previousPlaceId,
                    products: droppedProducts,
                });
            }
            if (stoppedByNewKitchen.length) {
                Order.emitAndLogDetached({ id: order.id }, "core:order-cooking-place-changed", order, stoppedByNewKitchen);
            }
            order.dishesCount = dishesCount;
            order.uniqueDishes = uniqueDishes;
            order.totalWeight = totalWeight.toNumber();
            // The placement, written down for the lines that survived the loop: each
            // line's stop, and the order's kitchens without a stop whose every line was
            // dropped. The first kitchen is the assigned one and always stays.
            const usedPlaces = new Set();
            for (const orderDish of orderDishesForPopulate) {
                if ((Number(orderDish.amount) || 0) <= 0)
                    continue;
                const placeId = placement.byOrderDish.get(orderDish.id)?.placeId ?? null;
                usedPlaces.add(placeId);
                if ((0, cooking_place_1.toPlaceId)(orderDish.cookingPoint) !== placeId) {
                    orderDish.cookingPoint = placeId;
                    await OrderDish.update({ id: orderDish.id }, { cookingPoint: placeId }).fetch();
                }
            }
            order.cookingPoints = placement.placeIds.filter((placeId, index) => index === 0 || usedPlaces.has(placeId));
            order.basketTotal = basketTotal.toNumber();
            /**
            * Calcualte promotion & Discount costs
            * Here calculates all discounts for order
             */
            // Promotion code
            if (order.isPromoting === false) {
                Order.emitAndLogDetached({ id: order.id }, "core:count-before-promotion", order);
                try {
                    let promotionAdapter = Adapter.getPromotionAdapter();
                    // set lock
                    order.isPromoting = true;
                    await Order.update({ id: order.id }, { isPromoting: true }).fetch();
                    // The applied code is checked again at every recount: switched off, out of its dates or hours since, it
                    // leaves the order as if the visitor had removed it - a code on the order is one that works.
                    if (order.promotionCode !== null && order.promotionCodeCheckValidTill !== null) {
                        const applies = new Date(order.promotionCodeCheckValidTill) > new Date();
                        const promotionCode = applies ? await PromotionCode.getValidPromotionCode(order.promotionCodeString) : null;
                        if (promotionCode && promotionCode.promotion && typeof promotionCode.promotion === "object") {
                            order.promotionCode = promotionCode;
                        }
                        else {
                            sails.log.debug(`Count: promotion code [${order.promotionCodeString}] no longer works, taken off order [${order.id}]`);
                            await Order.log({ id: order.id }, "info", "core", `Promotion code [${order.promotionCodeString}] no longer works - taken off`, {});
                            order.promotionCode = null;
                            order.promotionCodeCheckValidTill = null;
                            order.promotionCodeString = null;
                            order.promotionCodeDescription = null;
                        }
                    }
                    else {
                        order.promotionCode = null;
                        order.promotionCodeCheckValidTill = null;
                    }
                    let orderPopulate = structuredClone(order);
                    orderPopulate.dishes = orderDishesForPopulate;
                    /**
                     * All promotions handlers are calculated here, the main idea is that the order is modified during execution.
                     * The developer who creates promotions must take care of order in database and order runtime object.
                     */
                    let orderPromoted = await promotionAdapter.processOrder(orderPopulate);
                    delete (orderPopulate.dishes);
                    delete (order.promotionCode);
                    if (orderPopulate.promotionCode) {
                        orderPopulate.promotionCode = orderPopulate.promotionCode.id;
                        order.promotionCode = orderPopulate.promotionCode;
                    }
                    orderPopulate.discountTotal = orderPromoted.discountTotal;
                    orderPopulate.promotionFlatDiscount = orderPromoted.promotionFlatDiscount;
                    order = orderPopulate;
                    let promotionOrderToSave = {
                        promotionCode: order.promotionCode,
                        promotionCodeCheckValidTill: order.promotionCodeCheckValidTill,
                        promotionCodeString: order.promotionCodeString,
                        promotionCodeDescription: order.promotionCodeDescription,
                        promotionState: order.promotionState,
                        promotionErrors: order.promotionErrors,
                        promotionUnorderable: order.promotionUnorderable,
                        discountTotal: order.discountTotal,
                        promotionFlatDiscount: order.promotionFlatDiscount,
                        promotionDelivery: order.promotionDelivery,
                    };
                    await Order.update({ id: order.id }, promotionOrderToSave).fetch();
                    await Order.log({ id: order.id }, "debug", "core", "countCart: promotions applied", { discountTotal: order.discountTotal, promotionFlatDiscount: order.promotionFlatDiscount, hasPromocode: !!order.promotionCodeString });
                }
                catch (error) {
                    await Order.log({ id: order.id }, "error", "core", "countCart: promotion failed", { error: error?.message || error });
                    sails.log.error(`Core > order > promotion calculate fail: `, error);
                }
                finally {
                    // finally
                    order.isPromoting = false;
                    await Order.update({ id: order.id }, { isPromoting: false }).fetch();
                }
                Order.emitAndLogDetached({ id: order.id }, "core:order-after-promotion", order);
            }
            // Force unpopulated promotionCode, TODO: debug it why is not unpopulated here?!
            if (typeof order.promotionCode !== "string" && order.promotionCode?.id !== undefined) {
                order.promotionCode = order.promotionCode.id;
            }
            // Calculate delivery costs
            let delivery = {
                deliveryTimeMinutes: 0,
                allowed: false,
                cost: 0,
                item: "",
                message: ""
            };
            let softDeliveryCalculation = null;
            let withoutAddress = null;
            if (order.serviceType === "delivery") {
                // The SOFT_DELIVERY_CALCULATION setting disables strict checking of the delivery address.
                softDeliveryCalculation = await Settings.get("SOFT_DELIVERY_CALCULATION");
                Order.emitAndLogDetached({ id: order.id }, "core:count-before-delivery-cost", order);
                // order.promotionDelivery is preferred over the delivery setting
                if (order.promotionDelivery && isValidDelivery(order.promotionDelivery)) {
                    delivery = order.promotionDelivery;
                }
                else if ((0, given_1.isAddressGiven)(order.address)) {
                    const deliveryAdapter = await Adapter.get("delivery");
                    Order.emitAndLogDetached({ id: order.id }, "core:order-check-delivery", order);
                    try {
                        delivery = await deliveryAdapter.calculate(order);
                        // What the kitchens a basket was spread over add to the price.
                        delivery = await menuAdapter.adjustDelivery(order, delivery);
                        // The time the RMS gives for the address; the kitchen assignment above wrote its coordinate.
                        delivery = await (0, rms_time_1.withRmsDeliveryTime)(delivery, order.address?.coordinate);
                    }
                    catch (error) {
                        sails.log.error("deliveryAdapter.calculate error:", error);
                        await Order.log({ id: order.id }, "error", "core", "countCart: delivery calculation failed", { error: error?.message || error });
                        delivery = {
                            allowed: false,
                            cost: 0,
                            item: undefined,
                            message: String(error).replace(/[^\w\s]/gi, ''),
                            deliveryTimeMinutes: undefined,
                            hasError: true
                        };
                    }
                }
                else if (withoutAddress = await deliveryWithoutAddress(order, menuAdapter)) {
                    // No address yet, and the adapter says the address cannot change the price.
                    delivery = withoutAddress;
                }
                else if (softDeliveryCalculation) {
                    // No address yet: a basket built before `FIELDS_FOR_ORDER_INITIALIZATION`
                    // asked for one, or switched to delivery after it was built. Soft
                    // calculation answers it the way it answers an address the adapter
                    // cannot price — a manager will call. The adapter answers those itself.
                    delivery = {
                        allowed: true,
                        cost: null,
                        item: undefined,
                        message: await (0, soft_delivery_1.softDeliveryMessage)(),
                        deliveryTimeMinutes: null,
                    };
                }
            }
            else {
                delivery = null;
                if (order.promotionDelivery) {
                    sails.log.warn(`!!! Cehck it >> Order.promotionDelivery in self service`);
                }
            }
            order.delivery = delivery;
            // What the total adds for delivery. An invalid delivery adds nothing.
            //
            // `strict` is the opposite of soft: under soft calculation an allowed
            // delivery with no cost is a valid answer, and its message — "a manager
            // will call" — is exactly what the basket has to show. Passing the flag
            // straight through was what left the basket blank.
            let deliveryCost = 0;
            if (order.delivery && isValidDelivery(order.delivery, !softDeliveryCalculation)) {
                if (order.delivery.item) {
                    // A delivery charged as a product costs what the product costs; a
                    // product that is not in the catalog charges nothing.
                    const deliveryItem = await Dish.findOne({ where: { or: [{ id: order.delivery.item }, { rmsId: order.delivery.item }] } });
                    order.delivery.cost = deliveryItem ? deliveryItem.price : 0;
                }
                // `null` is the soft answer — the cost is unknown, not zero — but the
                // total is arithmetic and needs a number; the message carries the rest.
                deliveryCost = order.delivery.cost ?? 0;
            }
            // The promised time, once delivery and the kitchen are both settled.
            //
            // After pricing rather than before: the floor on the delivery leg is the
            // adapter's answer, and it arrives with the rest of the calculation. Core
            // does not read the zone itself — `DeliveryZone` belongs to the adapter.
            // Failing to estimate is never fatal: an order with no address, no
            // coordinates or no cooking times simply quotes what it always quoted.
            if (order.delivery) {
                try {
                    const kitchenPlace = kitchen.placeId ? await Place.findOne({ id: kitchen.placeId }) : null;
                    const estimate = await (0, order_timing_1.estimateDeliveryTime)({
                        // Only lines that survived the loop above. A line the new kitchen
                        // stopped is trimmed to zero and removed, but it is still in this
                        // array — quoting its cooking time would promise the customer time
                        // for a product that is no longer in their basket.
                        products: orderDishesForPopulate
                            .filter((orderDish) => (Number(orderDish.amount) || 0) > 0)
                            .map((orderDish) => orderDish.dish)
                            .filter((dish) => dish && typeof dish !== "string"),
                        kitchen: kitchenPlace?.coordinate ?? null,
                        customer: kitchen.coordinate,
                        minDeliveryMinutes: order.delivery.deliveryTimeMinutes ?? null,
                    }, await Adapter.get("delivery"));
                    order.delivery.preparationMinutes = estimate.preparationMinutes;
                    order.delivery.totalTimeMinutes = estimate.totalMinutes;
                    order.delivery.distanceKm = estimate.distanceKm ?? undefined;
                    order.delivery.travelTimeSource = estimate.travelSource;
                    if (!(0, order_timing_1.fitsMaxWait)(estimate, order.maxWaitMinutes)) {
                        // Recorded, not refused. The basket is still being built and the
                        // estimate shrinks as lines are removed; `checkDate` is where a
                        // promise that cannot be kept stops an order being placed.
                        await Order.log({ id: order.id }, "info", "core", "countCart: estimate exceeds the stated maximum wait", {
                            maxWaitMinutes: order.maxWaitMinutes,
                            totalMinutes: estimate.totalMinutes,
                        });
                    }
                }
                catch (error) {
                    sails.log.error("countCart: delivery time estimate failed", error);
                }
            }
            Order.emitAndLogDetached({ id: order.id }, "core:count-after-delivery-cost", order);
            // END calculate delivery cost
            // basketTotal holds only what the guest added, so promotion thresholds don't count
            // promotion rows. Those rows are still paid for: a promo dish at a special price
            // costs its itemTotal, a notForSale gift was zeroed above and adds nothing.
            const promotionOrderDishes = await OrderDish.find({ order: order.id, addedBy: "promotion" });
            const promotionTotal = promotionOrderDishes.reduce((sum, orderDish) => sum.plus(orderDish.itemTotal ?? 0), new decimal_js_1.default(0));
            order.total = new decimal_js_1.default(basketTotal).plus(promotionTotal).plus(deliveryCost).minus(order.discountTotal).toNumber();
            delete (order.dishes);
            order = (await Order.update({ id: order.id }, order).fetch())[0];
            await Order.log({ id: order.id }, "debug", "core", "countCart: completed", {
                basketTotal: order.basketTotal,
                discountTotal: order.discountTotal,
                deliveryCost,
                total: order.total,
                dishesCount: order.dishesCount
            });
            Order.emitAndLogDetached({ id: order.id }, "core:order-after-count", order);
            // Told to the device of the order whoever ran the recount - the customer, an operator, a kitchen that closed - and
            // after the basket is saved, so a storefront reading the order then sees it without them. The code and `data`
            // are for the window of a storefront; one that does not know the code shows the text. A device not listening
            // misses it, the basket is right either way.
            if (lost.size && order.deviceId) {
                // `left` - what the customer still has of the product: a line cut short is not a product gone.
                const dishes = [...lost.values()].map((dish) => ({
                    ...dish,
                    left: orderDishesForPopulate
                        .filter((line) => line.addedBy === "user" && line.dish?.id === dish.id)
                        .reduce((sum, line) => sum + (Number(line.amount) || 0), 0),
                }));
                await emitter.emit("send-message", {
                    deviceId: order.deviceId,
                    type: "info",
                    title: sails.__("The cart has changed"),
                    message: sails.__("Some products are not available here and were removed: %s", dishes.map((dish) => dish.name).join(", ")),
                    code: CART_TRIMMED_MESSAGE_CODE,
                    data: { orderId: order.id, dishes },
                });
            }
            return order;
        }
        catch (error) {
            sails.log.error(" error >", error);
            try {
                await Order.log(criteria, "error", "core", "countCart: failed", { orderId: criteriaOrderId, error: error?.message || error });
            }
            catch { }
        }
    },
    async doPaid(criteria, paymentDocument) {
        sails.log.debug("CORE > Order.doPaid() CALLED, criteria:", JSON.stringify(criteria));
        let order = await Order.findOne(criteria);
        sails.log.debug("CORE > Order.doPaid() found order:", order?.id, "state:", order?.state, "paid:", order?.paid);
        if (order.paid) {
            sails.log.debug(`Order > doPaid: OrderRecord with id ${order.id} is paid`);
            return;
        }
        await Order.log({ id: order.id }, "info", "core", "doPaid: processing payment", { amount: paymentDocument.amount, paymentMethod: paymentDocument.paymentMethod });
        try {
            if (typeof paymentDocument.paymentMethod !== "string") {
                throw `Type error paymentDocument.paymentMethod should string`;
            }
            const paymentMethodId = paymentDocument.paymentMethod;
            let paymentMethodTitle = (await PaymentMethod.findOne({ id: paymentMethodId })).title;
            // Written with the payment itself: `Order.order` below reads the order
            // afresh, so a flag set on this copy alone would never reach an operator.
            const amountMismatch = order.total !== paymentDocument.amount;
            if (amountMismatch) {
                await Order.log({ id: order.id }, "warn", "core", "doPaid: amount mismatch", { total: order.total, paidAmount: paymentDocument.amount });
            }
            // A payment confirmed by hand (PaymentDocument.confirm) is marked in the comment, so the
            // operator and the kitchen see it in the RMS too
            const manualConfirmation = paymentDocument.data?.manualConfirmation;
            await Order.update({ id: paymentDocument.originModelId }, {
                paid: true,
                paymentMethod: paymentDocument.paymentMethod,
                paymentMethodTitle: paymentMethodTitle,
                ...(amountMismatch && { problem: true }),
                ...((amountMismatch || manualConfirmation) && {
                    comment: [
                        order.comment,
                        amountMismatch && "Attention, the composition of the order was changed, the bank account received:" + paymentDocument.amount,
                        manualConfirmation && `${await (0, bindLocales_1.coreI18n)("Payment confirmed manually")}: ${manualConfirmation.reason}`,
                    ].filter(Boolean).join("\n"),
                }),
            }).fetch();
            sails.log.debug("Order > doPaid: ", order.id, order.state, order.total, paymentDocument.amount);
            if (order.state !== "PAYMENT") {
                sails.log.error("Order > doPaid: is strange order state is not PAYMENT", order);
            }
            await Order.order({ id: order.id });
            Order.emitAndLogDetached({ id: order.id }, "core:order-after-dopaid", order);
        }
        catch (e) {
            const message = [
                "============================================================",
                "!!! CRITICAL: MONEY-IN, ORDER-NOT-PLACED CONDITION !!!",
                "",
                "We reach this branch AFTER paid=true has already been written",
                "to the order (see Order.update above), which means the customer",
                "has been charged but Order.order() failed — the order was NOT",
                "dispatched to the kitchen / RMS.",
                "",
                "Common causes:",
                "  - state was rolled back to CART by a concurrent basket mutation",
                "    (race between gateway callback and the user editing the cart);",
                "  - amount mismatch (total !== paymentDocument.amount);",
                "  - RMS adapter rejected the order;",
                "  - maintenance mode is active.",
                "",
                "The customer either gets nothing for their money, or we ship a",
                "basket different from what they paid for. EITHER WAY this needs",
                "a human (operator / on-call) to look at it within minutes.",
                "============================================================"
            ];
            // "TODO: wire an alert here (Notification + operator dashboard +",
            // "ideally external channel like Telegram/email). Until that lands,",
            // "grep your logs for \"Order > doPaid error\" — every hit is an incident.",
            sails.log.error("Order > doPaid error: ", message.join("\n"), e);
            await Order.log({ id: order.id }, "error", "core", "doPaid: failed", { error: e?.message || e });
            await Order.log({ id: order.id }, "error", "core", "!!! CRITICAL: MONEY-IN, ORDER-NOT-PLACED CONDITION !!!", { error: message });
            Order.emitAndLogDetached({ id: order.id }, "core:order-after-dopaid-error", order, e);
            throw e;
        }
    },
    /**
     * The gateway confirmed a superseded payment: the basket changed after the payment link
     * was issued and the gateway could not cancel it (see PaymentDocument.invalidate).
     * The money matches the old basket, not the current one, so the order is neither placed
     * nor marked paid. It is flagged as a problem and the operator is alerted — refunding
     * (or placing the order by hand) is a human decision.
     */
    async doPaidSuperseded(criteria, paymentDocument) {
        const order = await Order.findOne(criteria);
        if (!order)
            throw `Order > doPaidSuperseded: order not found for payment ${paymentDocument.id}`;
        sails.log.error(`Order > doPaidSuperseded: order ${order.id} received superseded payment ${paymentDocument.id} (${paymentDocument.amount}), order not placed`);
        await Order.update({ id: order.id }, { problem: true }).fetch();
        await Order.log({ id: order.id }, "error", "core", "payment: superseded payment was paid — order not placed, refund manually", {
            paymentDocumentId: paymentDocument.id,
            externalId: paymentDocument.externalId,
            paidAmount: paymentDocument.amount,
            orderTotal: order.total,
            state: order.state,
        });
        Order.emitAndLogDetached({ id: order.id }, "core:order-superseded-payment-paid", order, paymentDocument);
        await NotificationManager.sendMessageToDeliveryManager("error", `${await (0, bindLocales_1.coreI18n)("Payment received for a changed basket, the order was not placed. Refund the payment manually")}: ` +
            `${order.shortId}, ${paymentDocument.amount}, ${paymentDocument.externalId}`);
    },
    async doFinalize(criteriaOne, state) {
        let order = await Order.findOne(criteriaOne);
        await Order.log({ id: order.id }, "info", "core", `doFinalize: ${state}`, { total: order.total, paid: order.paid });
        let user = null;
        let isNewUser = false;
        if (state === "DONE" && !order.user) {
            // A guest order goes through the one and only User factory (design2 Д6). No `login`, no
            // synthetic `<phone>@localhost`: the account is keyed by its id and reachable through an
            // AuthIdentity(provider:"phone").
            //
            // That identity is deliberately created WITHOUT a proof: the number was typed into a
            // checkout form, nobody proved anything. It holds the unique key — so the guest's next
            // order lands in the same profile instead of forking a duplicate — but it grants no way in
            // until its real owner passes an OTP and adopts it (extend §5.2). `verified` is a
            // projection of that proof now, which is why nothing here sets it (design2 Д7).
            const before = await AuthIdentity.findByExternal("phone", AuthService_1.default.normalizePhone(order.customer.phone));
            const materialized = await AuthService_1.default.materializeUser({
                firstName: order.customer.name,
                phone: order.customer.phone,
            });
            user = materialized.user;
            isNewUser = !before;
            await Order.update({ id: order.id }, { user: user.id }).fetch();
        }
        await Order.next(criteriaOne, state);
        // A guest's delivered address becomes one of the saved ones of the account the block above found or
        // made. A customer's own order kept its address when it was placed (Order.order): one they deleted since
        // stays deleted.
        if (user && order.serviceType === "delivery" && order.address) {
            await UserLocation.remember(user.id, order.address);
        }
        Order.emitAndLogDetached({ id: order.id }, "core:order-after-done", order, user, { isNewUser });
    },
    async doCart(criteriaOne) {
        let order = await Order.findOne(criteriaOne);
        if (order.state !== 'NEW') {
            sails.log.debug(`Order > doCart: Check order ${order.id} state is ${order.state}`);
            throw `Do order state the 'CART' failed: state error`;
        }
        // Whether an address is required at all is `addDish`'s question, asked
        // before this. What is left here is the shape of one that is there.
        if (order.serviceType === "delivery" && (0, given_1.isAddressGiven)(order.address)) {
            await checkAddress(order.address, (await (await Adapter.get("geo")).describe(order.address)).selfAddressed);
        }
        await Order.next({ id: order.id }, "CART");
        return await Order.findOne({ id: order.id });
    },
    async applyPromotionCode(criteria, promotionCodeString) {
        let order = await Order.findOne(criteria);
        let updateData = {};
        const normalizedPromotionCodeString = promotionCodeString === null || promotionCodeString === undefined
            ? null
            : String(promotionCodeString).trim().toUpperCase() || null;
        if (["DONE", "REJECT"].includes(order.state))
            throw `Order with orderId ${order.id} - was finished (${order.state})`;
        if (!["CART", "CHECKOUT", "PAYMENT"].includes(order.state))
            throw `Order with orderId ${order.id} - apply promocode on current state: (${order.state})`;
        if (!normalizedPromotionCodeString) {
            updateData = {
                promotionCode: null,
                promotionCodeCheckValidTill: null,
                promotionCodeString: null,
                promotionCodeDescription: null
            };
            await Order.log({ id: order.id }, "info", "core", `Promotion code removed`, { state: order.state });
        }
        else {
            const validPromotionCode = await PromotionCode.getValidPromotionCode(normalizedPromotionCodeString);
            const isValidTill = "2099-01-01T00:00:00.000Z"; // TODO: recursive check Codes and Promotions
            // A code switches on the promotions it is linked to and does nothing by itself: one of nothing but
            // switched-off promotions (or of none at all) is refused here, at the apply, instead of sitting on the
            // order and discounting nothing (C22, `marketing.plan.md`). The cash desk and the storefront then say
            // "the code did not fit", which they can already do.
            const givesSomething = validPromotionCode ? (0, promotion_code_1.promotionCodeGives)(validPromotionCode) : false;
            if (validPromotionCode && !givesSomething) {
                await Order.log({ id: order.id }, "warn", "core", `Promotion code [${normalizedPromotionCodeString}] has no promotion that works`, { promotionCodeId: validPromotionCode.id });
                sails.log.debug(`Every promotion of ${normalizedPromotionCodeString} is switched off, order: [${order.id}]`);
            }
            if (validPromotionCode && givesSomething) {
                let description = validPromotionCode.description;
                updateData = {
                    promotionCode: validPromotionCode.id,
                    promotionCodeCheckValidTill: isValidTill,
                    promotionCodeString: normalizedPromotionCodeString,
                    promotionCodeDescription: description
                };
                await Order.log({ id: order.id }, "info", "core", `Promotion code [${normalizedPromotionCodeString}] applied`, { promotionCodeId: validPromotionCode.id, description });
            }
            else {
                updateData = {
                    promotionCode: null,
                    promotionCodeCheckValidTill: null,
                    promotionCodeString: normalizedPromotionCodeString,
                    promotionCodeDescription: `Promocode expired or not valid`
                };
                sails.log.debug(`No valid promocodes for ${normalizedPromotionCodeString} order: [${order.id}]`);
                await Order.log({ id: order.id }, "warn", "core", `Promotion code [${normalizedPromotionCodeString}] is expired or not valid`);
            }
        }
        // Ensure CART state (and cancel any pending payment) BEFORE writing promo code.
        await Order.next(order.id, "CART");
        await Order.update({ id: order.id }, updateData).fetch();
        const basket = await Order.countCart({ id: order.id });
        return basket;
    },
    /**
     * Write a log entry for an order.
     * Always emits "core:order-log" regardless of settings.
     * Controlled by ORDER_LOG_DISABLE (skip write) and ORDER_LOG_USE_MAP (store in memory).
     * DB writes are debounced (5s) to batch multiple entries.
     */
    async log(criteria, level, module, message, ...data) {
        return OrderLogHelper_1.default.log(criteria, level, module, message, ...data);
    },
    /**
     * Get logs for an order. Reads from Map or DB depending on ORDER_LOG_USE_MAP setting.
     * Flushes pending debounce buffer before reading from DB.
     */
    async getLogs(criteria) {
        return OrderLogHelper_1.default.getLogs(criteria);
    },
    /**
     * Await emitter.emit and log any handler errors/timeouts into order log.
     */
    async emitAndLog(criteria, eventName, ...args) {
        return OrderLogHelper_1.default.emitAndLog(criteria, eventName, ...args);
    },
    /**
     * Fire emitter.emit without awaiting it and log handler errors/timeouts into order log.
     */
    emitAndLogDetached(criteria, eventName, ...args) {
        return OrderLogHelper_1.default.emitAndLogDetached(criteria, eventName, ...args);
    },
    /**
     * State transition method with validation
     * @param criteria - Order criteria (id string or query object)
     * @param nextState - Target state to transition to
     */
    async next(criteria, nextState) {
        const query = typeof criteria === 'string' ? { id: criteria } : criteria;
        // Get current order to check current state
        const order = await Order.findOne(query);
        if (!order) {
            throw new Error(`Order not found for criteria: ${JSON.stringify(query)}`);
        }
        const currentState = order.state;
        // Same-state transition is a no-op (used as "ensure state" pattern)
        if (currentState === nextState) {
            return;
        }
        const allowedTransitions = (0, OrderStateFlow_1.getAllowedOrderTransitions)(currentState);
        // Validate transition
        if (!allowedTransitions.includes(nextState)) {
            throw new Error(`Invalid state transition: ${currentState} → ${nextState}. ` +
                `Allowed transitions from ${currentState}: ${allowedTransitions.join(', ') || 'none'}`);
        }
        // Once paid=true is written, the basket is frozen — money is in and the
        // order is on its way to ORDER (see Order.doPaid). Allowing →CART here
        // would be the money-in/order-not-placed race: a concurrent addDish
        // arriving in the ~10-200ms window between `Order.update({paid:true})`
        // and `Order.order()` inside doPaid would otherwise roll the order back
        // to CART, doPaid's `Order.order()` would then throw "in state CART",
        // and we'd ship a basket different from what the customer paid for.
        if (nextState === "CART" && order.paid === true) {
            throw new Error(`Order ${order.id} is already paid — cart is frozen, cannot transition back to CART`);
        }
        // Rolling back to CART from an in-payment state means the basket is about to
        // be edited; the outstanding payment link must be invalidated first so the
        // gateway can't confirm a payment for a basket that no longer exists.
        // If cancelOrderPayment throws (the pending payment turned out to be paid), the
        // state stays where it is — caller's mutation must abort, otherwise we
        // re-introduce the original race.
        if (nextState === "CART" &&
            (currentState === "CHECKOUT" || currentState === "PAYMENT")) {
            const registeredPayment = currentState === "PAYMENT"
                ? await PaymentDocument.findOne({
                    originModel: "order",
                    originModelId: order.id,
                    paid: false,
                    status: "REGISTERED",
                    supersededAt: null,
                })
                : undefined;
            // CHECKOUT alone does not mean that a payment link exists. Ask only when
            // the order is actually waiting for payment and the gateway link was
            // registered successfully.
            if (registeredPayment && order.deviceId) {
                const answerId = await global.DialogBox.ask((0, cancelPaymentDialog_1.buildCancelPaymentDialog)(order.locale), order.deviceId, 60000);
                if (answerId !== cancelPaymentDialog_1.CANCEL_PAYMENT_DIALOG_CONFIRM) {
                    throw new Error(`Order ${order.id}: user declined to cancel pending payment — basket change aborted`);
                }
            }
            await Order.cancelOrderPayment({ id: order.id });
        }
        const patch = { state: nextState };
        if (nextState === "ORDER" && !order.orderedAt) {
            patch.orderedAt = Math.floor(Date.now() / 1000);
        }
        if (nextState === "DONE" || nextState === "REJECT") {
            patch.completedAt = Math.floor(Date.now() / 1000);
        }
        // Perform transition
        const updated = (await Order.update(query, patch).fetch())[0];
        if (updated) {
            // The stops carry copies of the state and the times a board selects by (plan C2).
            await (0, order_stops_1.syncOrderStops)({ id: String(updated.id) });
            Order.emitAndLogDetached({ id: updated.id }, "core:order-after-count", updated);
            if (nextState === "ON_THE_WAY") {
                // Typed customer notification (notifications pipeline); detached.
                void emitOrderNotificationEvent(updated.id, "order_on_the_way");
            }
            if (nextState === "DONE" || nextState === "REJECT") {
                // Finished orders must not receive delayed follow-ups (sendDelaySec).
                NotificationService_1.NotificationService.cancelPendingForOrder(updated.id).catch((error) => sails.log.error(`Order > cancelPendingForOrder failed for order ${updated.id}`, error));
            }
        }
    }
};
// Waterline model export
module.exports = {
    primaryKey: "id",
    attributes: attributes,
    ...Model,
    get ORDERED_STATES() {
        return ORDERED_STATES;
    },
};
// LOCAL HELPERS
/////////////////////////////////////////////////////////////////
/**
 * Fire a typed notification event for an order (NotificationService pipeline).
 * Never throws: notification problems must not break the order flow.
 * The context shape follows CORE_ORDER_SCHEMA in NotificationEventRegistry — keep in sync.
 */
/**
 * The delivery of a basket without an address, when the adapter can price one
 * (`DeliveryAdapter.calculateWithoutAddress`); `null` otherwise, and on a failure —
 * the basket then goes on as it always did without an address.
 */
async function deliveryWithoutAddress(order, menuAdapter) {
    try {
        const deliveryAdapter = await Adapter.get("delivery");
        const delivery = await deliveryAdapter.calculateWithoutAddress?.(order);
        if (!delivery)
            return null;
        // What the kitchens a basket was spread over add to the price, as with an address.
        return { ...(await menuAdapter.adjustDelivery(order, delivery)), preliminary: true };
    }
    catch (error) {
        sails.log.error("deliveryAdapter.calculateWithoutAddress error:", error);
        await Order.log({ id: order.id }, "error", "core", "countCart: delivery calculation without an address failed", { error: error?.message || error });
        return null;
    }
}
async function emitOrderNotificationEvent(orderId, eventKey) {
    try {
        const order = await Order.findOne({ id: orderId }).populate("user");
        if (!order)
            return;
        const orderDishes = await OrderDish.find({ order: order.id }).populate("dish");
        const user = order.user && typeof order.user === "object" ? order.user : null;
        // Order.customer is the authoritative contact for the order — present even for
        // guest orders without a bound account. It is surfaced as the notification
        // recipient and a top-level {{customer.*}} template branch, taking priority over
        // the linked account (an account may differ from who the order is actually for).
        const customer = order.customer
            ? {
                name: order.customer.name,
                phone: order.customer.phone
                    ? `${order.customer.phone.code || ""}${order.customer.phone.number || ""}`
                    : undefined,
            }
            : undefined;
        const context = {
            order: {
                id: order.id,
                number: order.rmsOrderNumber || order.shortId,
                shortId: order.shortId,
                state: order.state,
                total: order.total,
                basketTotal: order.basketTotal,
                deliveryCost: order.delivery?.cost ?? 0,
                dishesCount: order.dishesCount,
                comment: order.comment,
                paymentMethod: order.paymentMethodTitle,
                date: order.date,
                customer,
                address: order.address
                    ? {
                        formatted: order.address.formatted,
                        home: order.address.home,
                        city: order.address.city,
                    }
                    : undefined,
                dishes: orderDishes
                    .filter((orderDish) => orderDish.dish && typeof orderDish.dish === "object")
                    .map((orderDish) => ({ name: orderDish.dish.name, amount: orderDish.amount })),
            },
        };
        if (user) {
            context.user = {
                firstName: user.firstName,
                lastName: user.lastName,
                phone: user.phone ? `${user.phone.code || ""}${user.phone.number || ""}` : undefined,
                email: user.email,
                birthday: user.birthday,
            };
        }
        // Top-level {{customer.*}} so any order template can render the real recipient
        // without digging through {{order.customer.*}} and regardless of account binding.
        if (customer)
            context.customer = customer;
        // The locale attribute is commented out in the model but may exist on the record
        // (see buildCancelPaymentDialog usage); resolveNotificationLocale has fallbacks.
        const orderLocale = order.locale || undefined;
        const results = await NotificationService_1.NotificationService.emit(eventKey, {
            recipient: {
                ...(user ? { userId: user.id, user } : {}),
                // Customer first (the real contact), even when an account is linked.
                name: customer?.name
                    || (user ? [user.firstName, user.lastName].filter(Boolean).join(" ").trim() || undefined : undefined),
                phone: customer?.phone
                    || (user?.phone ? `${user.phone.code || ""}${user.phone.number || ""}` : undefined),
                locale: orderLocale,
            },
            context,
            // Customer-facing event even for guest orders; without user the dispatcher
            // delivers via the order's device (priorityDeviceId) or records a failed
            // attempt that is visible to the operator in the admin panel.
            groupTo: "user",
            priorityDeviceId: order.deviceId || null,
            meta: { sourceModule: "core/order" },
        });
        // Trace each emitted notification from the order timeline: one log line per
        // notification type, carrying its Notification id and delivery status. A
        // non-delivered notification (skipped/error) is logged at "warn" so the
        // operator sees the problem in the order log; the id opens the Notification
        // record with status and the full waterfall trace.
        for (const result of results) {
            const delivered = result.status === "sent" || result.status === "scheduled";
            const level = delivered ? "info" : "warn";
            // Prefer the persisted Notification.status ("failed"/"sent"/...) so a
            // delivery error is explicit in the order log; fall back to emit status.
            const statusLabel = result.notificationStatus || result.status;
            await Order.log({ id: orderId }, level, "notification", `Notification ${result.notificationId || "(no id)"} ${statusLabel} [event=${eventKey}, type=${result.typeKey}]`, {
                notificationId: result.notificationId || null,
                eventKey,
                typeKey: result.typeKey,
                status: result.status,
                notificationStatus: result.notificationStatus,
                requestedChannels: result.requestedChannels,
                reason: result.reason,
            });
        }
    }
    catch (error) {
        sails.log.error(`Order > notification event "${eventKey}" failed for order ${orderId}`, error);
    }
}
async function checkCustomerInfo(customer) {
    if (!customer.name) {
        throw {
            code: 1,
            error: "customer.name is required",
        };
    }
    if (!customer.phone) {
        throw {
            code: 2,
            error: "customer.phone is required",
        };
    }
    if (!customer.phone.code || !customer.phone.number) {
        throw {
            code: 2,
            error: "customer.phone is required",
        };
    }
    let allowedPhoneCountries = await Settings.get("ALLOWED_PHONE_COUNTRIES");
    const strictPhoneValidation = await Settings.get("STRICT_PHONE_VALIDATION") ?? false;
    let isValidPhone = allowedPhoneCountries === undefined;
    if (strictPhoneValidation) {
        if (Array.isArray(allowedPhoneCountries)) {
            for (let countryCode of allowedPhoneCountries) {
                const country = sails.dictionaries.countries[countryCode];
                isValidPhone = (0, phoneValidByMask_1.phoneValidByMask)(customer.phone.code + customer.phone.number, country.phoneCode, country.phoneMask);
                if (isValidPhone)
                    break;
            }
        }
    }
    else {
        isValidPhone = true;
    }
    const nameRegex = await Settings.get("NAME_REGEX");
    if (nameRegex) {
        if (!new RegExp(nameRegex).test(customer.name)) {
            throw {
                code: 3,
                error: "customer.name is invalid",
            };
        }
    }
    if (!isValidPhone) {
        throw {
            code: 4,
            error: "customer.phone is invalid",
        };
    }
}
/**
 * The fields `FIELDS_FOR_ORDER_INITIALIZATION` requires before a product goes in.
 *
 * An address is a delivery's requirement, a point is the requirement of the two
 * types where the customer comes to it; each is skipped for the other. A field
 * without a value is refused with the code `ORDER_FIELD_REQUIRED` and the field:
 * the storefront asks how the order is received and puts the dish in after it.
 */
async function checkInitializationFields(order) {
    const fields = await Settings.get("FIELDS_FOR_ORDER_INITIALIZATION") ?? [];
    for (const field of fields) {
        if (!order.hasOwnProperty(field)) {
            throw new Error(`Missing required field: ${field}`);
        }
        if (field === "address" && order.serviceType !== "delivery")
            continue;
        if (field === "pickupPoint" && order.serviceType === "delivery")
            continue;
        // A city alone says whose kitchens to read, not where to deliver.
        if (field === "address" ? !(0, given_1.isAddressGiven)(order.address) : !(0, isValue_1.isValue)(order[field])) {
            const message = field === "address" || field === "pickupPoint"
                ? sails.__("Choose where to deliver the order or where to pick it up first")
                : sails.__("Fill in the order before adding dishes");
            throw refusal(message, { code: "ORDER_FIELD_REQUIRED", field });
        }
    }
}
async function checkAddress(address, selfAddressed, softDeliveryCalculation = false) {
    let error = [];
    if (!address.node && !address.formatted) {
        error.push({
            code: 5,
            error: "one of (node, formatted) is required",
        });
    }
    // A node that is itself the place to knock at — `selfAddressed`, the geo
    // adapter's answer — answers the question the house number asks. Anything above one — a street, a quarter — does not. Neither
    // does free text, unless it carries a coordinate: that is how a saved location
    // of a house comes back, its number in the line and its door in the point.
    if (!address.home && !selfAddressed && !(0, coordinate_1.coordinateFromAddress)(address)) {
        error.push({
            code: 6,
            error: "address.home is required",
        });
    }
    // A city, or a coordinate that makes one unnecessary. The city exists only to
    // qualify the address text for the geocoder, and an address that already
    // carries a coordinate never reaches one. Never substituted from a setting:
    // that substitution is what sends a street name to the wrong town.
    if (!address.city && !(0, coordinate_1.coordinateFromAddress)(address)) {
        error.push({
            code: 7,
            error: "address.city is required",
        });
    }
    if (error.length) {
        if (softDeliveryCalculation) {
            return error;
        }
        else {
            throw error[0];
        }
    }
}
/**
 * The RMS that cooks the order has the last word before it is placed: its stop list, its least sum, its zones and its
 * times (`RMSAdapter.checkOrder`). Its "no" is the customer's - code 30, in its own words. No answer is not a refusal:
 * the order goes on, and `Order.order` marks it a problem if the RMS does not take it either. No RMS - nothing to ask.
 */
async function checkWithRMS(order) {
    let adapter;
    try {
        adapter = await Adapter.getRMSAdapter();
    }
    catch {
        return;
    }
    let answer;
    try {
        answer = await adapter.checkOrder(order);
    }
    catch (error) {
        await Order.log({ id: order.id }, "warn", "core", "check: the RMS did not answer", { error: error instanceof Error ? error.message : String(error) });
        return;
    }
    if (answer.allowed)
        return;
    await Order.log({ id: order.id }, "warn", "core", "check: the RMS refused the order", { message: answer.message });
    throw { code: 30, error: answer.message };
}
/**
 * An order cooked at several kitchens needs an RMS that can take one.
 *
 * Checked before the order is placed rather than when it is sent, because the
 * only honest answers at send time are both bad: reject an order the customer
 * believes is confirmed, or push it through as one kitchen's work and let them
 * wait for food nobody is making. The plan names the second one as the thing
 * this iteration must not do.
 *
 * Everything about it is inert until a route exists. One kitchen — the state of
 * every order until a router module is installed — never reaches the capability
 * question at all, so an installation with no RMS, or an RMS written before this
 * existed, is unaffected.
 */
async function checkMultiKitchenSupport(order) {
    const route = Array.isArray(order.cookingPoints) ? order.cookingPoints.filter(Boolean) : [];
    if (route.length <= 1)
        return;
    let adapter = null;
    try {
        adapter = await Adapter.getRMSAdapter();
    }
    catch {
        // No RMS configured at all. Nothing will be sent anywhere, so there is
        // nothing to be incompatible with, and refusing here would block an
        // installation that simply does not use an RMS.
        return;
    }
    if (adapter?.supportsMultiKitchen === true)
        return;
    await Order.log({ id: order.id }, "warn", "core", "check: RMS cannot take a multi-kitchen order", {
        cookingPoints: route,
    });
    throw {
        code: 22,
        error: "RMS_MULTIPLACE_UNSUPPORTED",
    };
}
/**
 * The point a `pickup` or `dine-in` order is going to has to be able to take it.
 *
 * Two different refusals, because the customer can do something about only one:
 * a closed point may be open later or another one may be open now, while a point
 * that does not serve this type will never serve it. Neither is asked of a
 * delivery — that order's point is chosen by the kitchen resolver, not by the
 * customer, and it is the delivery calculation that refuses when nobody can cook.
 *
 * The point has to cook. A counter that hands over food cooked elsewhere is a
 * particular case not supported for now: nothing says which kitchen would cook
 * for it, and an order without a kitchen is not placed.
 */
async function checkPickupPoint(order, at) {
    if (order.serviceType === "delivery")
        return;
    const pickupPointId = (0, cooking_place_1.toPlaceId)(order.pickupPoint);
    if (!pickupPointId) {
        throw { code: 24, error: `PLACE_NOT_SERVING: no point chosen for ${order.serviceType}` };
    }
    const place = await Place.findOne({ id: pickupPointId });
    if (!place) {
        throw { code: 24, error: `PLACE_NOT_SERVING: point ${pickupPointId} does not exist` };
    }
    const serves = order.serviceType === "pickup" ? place.isPickupPoint === true : place.hasDiningArea === true;
    if (!serves || place.isCookingPoint !== true) {
        throw { code: 24, error: `PLACE_NOT_SERVING: ${place.title || place.id} does not serve ${order.serviceType}` };
    }
    if (!(0, cooking_place_1.placeIsOpen)(place, at)) {
        await Order.log({ id: order.id }, "warn", "core", "check: point is closed", {
            pickupPoint: pickupPointId,
            serviceType: order.serviceType,
        });
        throw { code: 23, error: "PLACE_CLOSED" };
    }
}
async function checkPaymentMethod(paymentMethodId) {
    if (!(await PaymentMethod.checkAvailable(paymentMethodId))) {
        throw {
            code: 8,
            error: "paymentMethod not available",
        };
    }
}
/**
 * Resolve the active timezone.
 *
 * The TZ setting may legitimately be empty (no default is applied for it).
 * When it is, fall back to the TZ environment variable, and only then to undefined.
 * No 'Etc/GMT' default is applied — a missing timezone is surfaced as undefined so
 * callers can react (e.g. block ordering, propagate null to the frontend) instead of
 * silently computing dates in the wrong zone.
 * This is intentionally TZ-specific and must NOT be generalized into Settings,
 * because most settings must not silently pick up env/defaults.
 */
async function getTimezone() {
    const tzSetting = await Settings.get("TZ");
    if (typeof tzSetting === "string" && tzSetting.trim() !== "") {
        return (0, timezone_1.normalizeTimezone)(tzSetting);
    }
    // Legacy names are normalized here too: an operator env TZ=Asia/Saigon is valid for
    // Node but unknown to the worktime resolver.
    return (0, timezone_1.normalizeTimezone)(process.env.TZ || undefined);
}
/**
 * Drop `order.date` of a basket (CART) once that time has passed in the restaurant,
 * so the basket becomes "as soon as possible" and the storefront asks for a time again
 * instead of the checkout refusing it as "date is past". A checked basket (CHECKOUT)
 * is left as checked. Without a timezone or with an unreadable date nothing is done:
 * checkDate refuses those.
 */
async function dropPastDate(order) {
    if (order.state !== "CART" || !order.date)
        return;
    const timezone = await getTimezone();
    if (!timezone)
        return;
    let at;
    try {
        at = (0, zonedTime_1.orderDateToInstant)(order.date, timezone);
    }
    catch {
        return;
    }
    if (isNaN(at.getTime()) || at.getTime() >= Date.now())
        return;
    const date = order.date;
    order.date = null;
    await Order.updateOne({ id: order.id }, { date: null });
    await Order.log({ id: order.id }, "warn", "core", "countCart: the order time has passed, dropped", { date, timezone });
}
async function checkDate(order) {
    // Exactly one timing mode. Checked before anything else here, because every
    // check below reads `order.date` and an order that also carries a maximum wait
    // has not said which of the two it means.
    const timing = (0, order_timing_1.resolveOrderTiming)(order);
    if (timing.code) {
        throw { code: 20, error: timing.message ?? timing.code };
    }
    // The promise the customer was shown has to survive to checkout. It is
    // recomputed rather than trusted from `order.delivery`, which a client can
    // have gone stale on, and refused here rather than during the recount: a
    // basket mid-edit is allowed to be temporarily too slow, an order is not.
    if (timing.mode === "asap" && typeof order.maxWaitMinutes === "number" && order.delivery) {
        const promised = order.delivery.totalTimeMinutes;
        if (typeof promised === "number" && promised > order.maxWaitMinutes) {
            throw {
                code: 21,
                error: `Order cannot be ready within ${order.maxWaitMinutes} minutes; the estimate is up to ${promised}`,
            };
        }
    }
    // The timezone is mandatory to place an order: every date check below (the hours
    // of the point, "date is past", min delivery time, maintenance) is meaningless without it.
    // If it is not configured, refuse the order and shout loudly in the log.
    const timezone = await getTimezone();
    if (!timezone) {
        sails.log.error('\n' +
            '╔════════════════════════════════════════════════════════════════════╗\n' +
            '║  TIMEZONE IS NOT SET. The server timezone (TZ setting) is REQUIRED  ║\n' +
            '║  for correct order date handling and worktime checks.              ║\n' +
            '║  Orders CANNOT be placed until a valid timezone is configured.     ║\n' +
            '║  Set the "TZ" setting (e.g. "Etc/GMT") or the TZ env var.    ║\n' +
            '╚════════════════════════════════════════════════════════════════════╝');
        throw { code: 19, error: 'Server timezone is not configured, ordering is disabled' };
    }
    // A zone the worktime resolver cannot read makes every date check below throw and
    // the hours of the kitchens unreadable. Treat it like a missing timezone: refuse, loudly.
    if (!(0, timezone_1.isTimezoneSupported)(timezone)) {
        sails.log.error(`Order > checkDate: timezone [${timezone}] is unknown to @webresto/worktime, orders are refused. ` +
            `Choose another value in Settings > TZ (or the TZ env var)`);
        throw { code: 19, error: 'Server timezone is not supported, ordering is disabled' };
    }
    // order.date is the wall-clock time of the restaurant ("YYYY-MM-DD HH:mm"), in the
    // TZ setting. It is read in that timezone, not in the process one (utils/zonedTime).
    let orderInstant = null;
    if (order.date) {
        try {
            orderInstant = (0, zonedTime_1.orderDateToInstant)(order.date, timezone);
        }
        catch (e) {
            // An unknown zone name: Intl cannot read it
            sails.log.error(`Order > checkDate > TZ [${timezone}] is not readable:`, e);
            orderInstant = new Date(order.date);
        }
        if (isNaN(orderInstant.getTime())) {
            throw {
                code: 9,
                error: "date is not valid",
            };
        }
    }
    await checkPickupPoint(order, order.date ? new Date(order.date) : undefined);
    if (order.date) {
        const now = Date.now();
        if (orderInstant.getTime() < now) {
            throw {
                code: 15,
                error: "date is past",
            };
        }
        // A delivery cannot arrive sooner than its zone's floor, which the adapter
        // reports on the order (`delivery.deliveryTimeMinutes`). Pickup and dine-in
        // have no road and so no floor.
        const floorMinutes = order.serviceType === "delivery" ? order.delivery?.deliveryTimeMinutes ?? 0 : 0;
        const minDeliveryDate = now + floorMinutes * 60 * 1000;
        if (minDeliveryDate > orderInstant.getTime()) {
            throw {
                code: 17,
                error: `date is too soon. Minimum allowed time is ${minDeliveryDate}`,
            };
        }
        // Limit order date
        const possibleDatetime = await (0, order_timing_1.getOrderDateLimit)();
        if (orderInstant.getTime() > possibleDatetime.getTime()) {
            sails.log.error(`Order checkDate: ${orderInstant.getTime()} > ${possibleDatetime.getTime()}`);
            throw {
                code: 10,
                error: "delivery far, far away! allowed not after" + possibleDatetime,
            };
        }
        // Maintenance date check. Maintenance dates are instants (ISO), the order is compared by its instant too
        let maintenance = await Maintenance.getActiveMaintenance(orderInstant.toISOString());
        if (maintenance) {
            throw {
                code: 16,
                error: "date not allowed",
            };
        }
    }
}
/**
 * How many units of a line its modifiers have stock for in this context.
 *
 * A modifier is a product of the kitchen like any other — an RMS stops it the
 * same way — and one unit of the line takes `modifier.amount` of it. `used` is
 * what other lines of the basket already take of each modifier. Unlimited, or
 * a line without modifiers, is `Infinity`.
 */
async function unitsModifiersAllow(modifiers, context, used = new Map()) {
    const menuAdapter = await Adapter.get("menu");
    let units = Infinity;
    for (const modifier of modifiers ?? []) {
        const perUnit = Number(modifier.amount) || 0;
        if (perUnit <= 0)
            continue;
        // An unknown modifier is the price loop's to report; it has no stock here.
        const modifierDish = await Dish.findOne({ id: modifier.id });
        if (!modifierDish)
            continue;
        const verdict = await menuAdapter.canAddProduct(modifierDish, 1, context);
        if (!verdict.available)
            return 0;
        if (verdict.balance === dish_place_balance_1.UNLIMITED_BALANCE)
            continue;
        const left = verdict.balance - (used.get(modifier.id) ?? 0);
        units = Math.min(units, Math.max(0, Math.floor(left / perUnit)));
    }
    return units;
}
function isValidDelivery(delivery, strict = true) {
    // Check if the required properties exist and have the correct types. The
    // minutes may be `null`: a zone without a stated time and the soft fallback
    // both answer that way, and neither is an invalid delivery.
    if ((typeof delivery.deliveryTimeMinutes === 'number' || delivery.deliveryTimeMinutes === null) &&
        typeof delivery.allowed === 'boolean' &&
        typeof delivery.message === 'string') {
        // Soft delivery calculation
        if (strict !== true && delivery.allowed === true && delivery.cost === null) {
            return true;
        }
        // Check if both delivery.cost and delivery.item are not provided
        if (!(0, isValue_1.isValue)(delivery.cost) && !(0, isValue_1.isValue)(delivery.item)) {
            sails.log.error(`Check delivery error: delivery is not valid (delivery.cost and delivery.item not defined)`, delivery);
            sails.log.error(console.trace());
            return false;
        }
        else {
            // Check if delivery.cost is either undefined, null, or a number (including 0)
            if ((0, isValue_1.isValue)(delivery.cost) && typeof delivery.cost !== 'number') {
                sails.log.error(`Check delivery error: delivery is not valid (delivery.cost is not a number)`);
                sails.log.error(console.trace());
                return false;
            }
            // Check if delivery.item is either undefined, null, or a string
            if ((0, isValue_1.isValue)(delivery.item) && typeof delivery.item !== 'string') {
                sails.log.error(`Check delivery error: delivery is not valid (delivery.item is not a string)`);
                sails.log.error(console.trace());
                return false;
            }
        }
        return true;
    }
    sails.log.error(`Check delivery error: delivery is not valid`, delivery);
    return false;
}
