'use strict';

process.env.UNIQUE_SLUG === undefined ? "1" : process.env.UNIQUE_SLUG

export * from './models/BonusProgram';
export * from './models/DeliveryZone';

export * from './models/Dish';
export * from './models/Group';
export * from './models/Maintenance';
export * from './models/MediaFile';
export * from './models/Notification';
export * from './models/AuthAttempt';
export * from './models/AuthIdentity';
export * from './models/AuthMethod';
export * from './models/AuthSendLog';
export * from './models/Order';
export * from './models/OrderDish';
export * from './models/PaymentDocument';
export * from './models/PaymentMethod';
export * from './models/Place';
export * from './models/Settings';
export * from './models/City';
export * from './models/Address';
export * from './models/CatalogMeta';
export * from './models/DishMeta';
export * from './models/User';
export * from './models/UserBonusProgram';
export * from './models/UserBonusTransaction';
export * from './models/UserDevice';
export * from './models/UserLocation';
export * from './models/UserOrderHistory';
export * from './models/Promotion';

// Helpers
export * from './lib/order/OrderHelper'
export * from './lib/notifications/NotificationDispatcher'
export * from './lib/notifications/NotificationEventRegistry'
export * from './lib/notifications/NotificationTypeRegistry'
export * from './lib/notifications/NotificationTemplateRenderer'
export * from './lib/notifications/NotificationService'
export * from './lib/SetupChecklistRegistry'
export * from './lib/SetupChecklistService'
export * from './lib/AuthService'
export * from './lib/catalog-meta/engine'
export * from './lib/catalog-meta/demo-seed'
export { AuthAdapter } from './adapters'
export type {
  AuthFlowKind, PhoneProofMode, SecretOrigin, StepType, Offer, InitAuthAdapter, NormalizedProfile,
  StartResult, AuthCompleteInput, WebhookMeta, Signal, StartContext,
} from './adapters'

module.exports = function (sails: any) {
  return {
    defaults: require('./hook/defaults'),
    initialize: require('./hook/initialize').default(sails)
  };
};

module.exports.HookTools = require("./lib/hookTools");

