import Address from "../../../interfaces/Address";
import { CurrencyISOList } from "../../../interfaces/Country";
import { OrderRecord } from "../../../models/Order";
import DeliveryAdapter, { Delivery } from "../DeliveryAdapter";
import { getTranslatorFor } from "../../../lib/i18n/translator";

export class DefaultDeliveryAdapter extends DeliveryAdapter {
  public async checkAbility(address: Address): Promise<Delivery> {
    const minDeliveryTimeInMinutes = await Settings.get("MIN_DELIVERY_TIME_IN_MINUTES");
    const deliveryCost = await Settings.get("DELIVERY_COST");
    const freeDeliveryFrom = await Settings.get("FREE_DELIVERY_FROM");
    const minDeliveryAmount = await Settings.get("MIN_DELIVERY_AMOUNT");
    const currencyISO = await Settings.get("DEFAULT_CURRENCY_ISO") as CurrencyISOList;
    const messageTemplate = await Settings.get("CHECK_DELIVERY_MESSAGE_TEMPLATE");

    let currency = sails.dictionaries.currencies[currencyISO].currencySymbol;

    const messageData = {
        minDeliveryTime: minDeliveryTimeInMinutes,
        deliveryCost: deliveryCost,
        freeDeliveryFrom: freeDeliveryFrom,
        minDeliveryAmount: minDeliveryAmount,
        currency: currency
    };

    let message = messageTemplate;
    for (const [key, value] of Object.entries(messageData)) {
        if (value !== undefined && value !== null) {
            message = message.replace(new RegExp(`{{${key}}}`, 'g'), String(value));
        }
    }

    return { 
        deliveryTimeMinutes: minDeliveryTimeInMinutes, 
        allowed: true, 
        cost: deliveryCost, 
        item: null, 
        message: message 
    };
}
  

  public async getFreeDeliveryFrom(order?: OrderRecord): Promise<number | null> {
    // FREE_DELIVERY_FROM = 0 (the default) means there is no free-delivery threshold
    const freeDeliveryFrom = Number(await Settings.get("FREE_DELIVERY_FROM"));
    return freeDeliveryFrom > 0 ? freeDeliveryFrom : null;
  }

  /** The flat settings do not depend on the address: the cart gets the same delivery as the checkout */
  public async calculateWithoutAddress(order: OrderRecord): Promise<Delivery | null> {
    return await this.calculate(order);
  }

  public async calculate(order: OrderRecord): Promise<Delivery> {
    const deliveryCost = await Settings.get("DELIVERY_COST");
    const deliveryItem = await Settings.get("DELIVERY_ITEM");
    const deliveryMessage = await Settings.get("DELIVERY_MESSAGE");
    const minDeliveryAmount = await Settings.get("MIN_DELIVERY_AMOUNT");
    const minDeliveryTimeInMinutes = await Settings.get("MIN_DELIVERY_TIME_IN_MINUTES");

    const threshold = await this.getFreeDeliveryFrom(order);

    if(order.basketTotal < (minDeliveryAmount || 0)) {
      return  {
        allowed:false,
        deliveryTimeMinutes: minDeliveryTimeInMinutes ?? 60,
        cost: 0,
        item: undefined,
        message: getTranslatorFor(order.locale)("Minimum order amount: %s").replace("%s", String(minDeliveryAmount)),
        freeDeliveryFrom: threshold
      }
    }

    if (threshold !== null && order.basketTotal >= threshold) {
      return  {
        allowed: true,
        deliveryTimeMinutes: minDeliveryTimeInMinutes ?? 60,
        cost: 0,
        item: undefined,
        message: '',
        freeDeliveryFrom: threshold
      }
    } else {
      return  {
        allowed: true,
        deliveryTimeMinutes: minDeliveryTimeInMinutes ?? 60,
        cost: deliveryCost ? deliveryCost : 0,
        item: deliveryItem ?? undefined,
        message: deliveryMessage ?? '',
        freeDeliveryFrom: threshold
      }
    }
  }
}
