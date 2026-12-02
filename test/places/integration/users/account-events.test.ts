import { expect } from "chai";
import AuthService from "../../../../lib/AuthService";
import { Channel, NotificationManager } from "../../../../lib/notifications/NotificationManager";
import { NotificationTypeRegistry } from "../../../../lib/notifications/NotificationTypeRegistry";
import { resetDatabase } from "../../support/reset";

/**
 * What a module hears of an account, to pass it on to an external system: a login (`core:user-after-login`), the
 * deletion of the account while its identities are still there (`core:user-before-delete`), the deletion of a saved
 * address (`core:user-location-after-destroy`). A listener is taken off by its id (`emitter.off`).
 */
describe("Account events", function () {
  class SmsChannel extends Channel {
    public type = "sms";
    public forceSend = false;
    public forGroupTo = ["user"];
    public sortOrder = 0;
    public cost = 0;
    protected async send(): Promise<void> {}
  }
  const sms = new SmsChannel();
  const heard: { event: string; value: unknown }[] = [];
  const EVENTS = ["core:user-after-login", "core:user-before-delete", "core:user-location-after-destroy"] as const;

  before(async function () {
    await resetDatabase();
    process.env.DEFAULT_OTP = "123456";
    NotificationManager.registerChannel(sms);
    await NotificationTypeRegistry.load();
  });
  after(function () {
    delete process.env.DEFAULT_OTP;
    NotificationManager.channels.splice(NotificationManager.channels.indexOf(sms), 1);
  });
  beforeEach(function () {
    heard.length = 0;
  });
  afterEach(function () {
    for (const event of EVENTS) emitter.off(event, "account-events-test");
  });

  it("tells a login with the account", async function () {
    emitter.on("core:user-after-login", "account-events-test", (user: any) => void heard.push({ event: "login", value: user.id }));
    const deviceId = "device-account-events";
    const started = await AuthService.start({ purpose: "login", login: "15550000071", deviceId });
    const done = await AuthService.submit(started.id as string, (started.step as any).id, "123456", { deviceId });
    expect(done.status).to.equal("done");
    expect(heard).to.deep.equal([{ event: "login", value: done.user }]);
  });

  it("tells the deletion of an account before its identities go", async function () {
    const user = await User.create!({ firstName: "User 1", phone: { code: "+1", number: "5550000072" } }).fetch();
    await AuthIdentity.create!({ user: user.id, provider: "phone", externalId: "15550000072" }).fetch();
    emitter.on("core:user-before-delete", "account-events-test", async (deleted: any) => {
      heard.push({ event: "delete", value: { id: deleted.id, isDeleted: deleted.isDeleted, identities: await AuthIdentity.count!({ user: deleted.id }) } });
    });
    await User.delete(user.id!, "", true);
    expect(heard).to.deep.equal([{ event: "delete", value: { id: user.id, isDeleted: false, identities: 1 } }]);
    expect((await User.findOne!({ id: user.id })).isDeleted).to.equal(true);
  });

  it("tells the deletion of a saved address with the address, and a listener taken off hears nothing", async function () {
    const user = await User.create!({ firstName: "User 2", phone: { code: "+1", number: "5550000073" } }).fetch();
    const location = await UserLocation.create!({ user: user.id, formatted: "Street 1, 1", home: "1" }).fetch();
    emitter.on("core:user-location-after-destroy", "account-events-test", (destroyed: any) => void heard.push({ event: "address", value: destroyed.formatted }));
    await UserLocation.destroy!({ id: location.id }).fetch();
    expect(heard).to.deep.equal([{ event: "address", value: "Street 1, 1" }]);

    emitter.off("core:user-location-after-destroy", "account-events-test");
    const second = await UserLocation.create!({ user: user.id, formatted: "Street 1, 2", home: "2" }).fetch();
    await UserLocation.destroy!({ id: second.id }).fetch();
    expect(heard).to.have.length(1);
  });
});
