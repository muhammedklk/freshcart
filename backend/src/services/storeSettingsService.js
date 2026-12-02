import { StoreSettings } from '../models/StoreSettings.js';

export async function getStoreSettings(session = null) {
  const query = StoreSettings.findOne({ key: 'default' });
  if (session) query.session(session);
  let settings = await query;
  if (!settings) {
    try {
      settings = await StoreSettings.create([{ key: 'default' }], session ? { session } : {});
      settings = Array.isArray(settings) ? settings[0] : settings;
    } catch {
      settings = await StoreSettings.findOne({ key: 'default' });
    }
  }
  return settings;
}

export async function updateStoreSettings(updates) {
  const settings = await getStoreSettings();
  Object.assign(settings, updates);
  await settings.save();
  return settings;
}

export async function checkDeliveryServiceability({ pin = '', city = '' } = {}) {
  const settings = await getStoreSettings();
  const cleanPin = String(pin || '').trim();
  const cleanCity = String(city || '').trim().toLowerCase();

  let serviceable = true;
  if (cleanPin && settings.serviceablePinPrefixes?.length) {
    serviceable = settings.serviceablePinPrefixes.some((prefix) => cleanPin.startsWith(prefix));
  } else if (cleanCity && settings.serviceableCities?.length) {
    serviceable = settings.serviceableCities.some((c) => c.toLowerCase() === cleanCity);
  }

  return {
    serviceable,
    pin: cleanPin,
    city,
    expressEtaMinutes: settings.expressEtaMinutes,
    deliveryFee: settings.deliveryFee,
    freeDeliveryThreshold: settings.freeDeliveryThreshold,
    minimumOrderAmount: settings.minimumOrderAmount,
    deliverySlots: (settings.deliverySlots || []).filter((s) => s.active),
  };
}

