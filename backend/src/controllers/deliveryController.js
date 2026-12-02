import { checkDeliveryServiceability, getStoreSettings } from '../services/storeSettingsService.js';
import { sendSuccess } from '../utils/ApiResponse.js';
import { asyncHandler } from '../utils/asyncHandler.js';

export const checkDelivery = asyncHandler(async (req, res) => {
  const { pin = '', city = '' } = req.query;
  const result = await checkDeliveryServiceability({ pin, city });
  return sendSuccess(res, {
    message: result.serviceable ? 'Delivery available in this area' : 'Area outside standard express zone',
    data: result,
  });
});

export const getPublicDeliveryConfig = asyncHandler(async (_req, res) => {
  const settings = await getStoreSettings();
  return sendSuccess(res, {
    message: 'Delivery and store pricing rules fetched successfully',
    data: {
      storeName: settings.storeName,
      storeLogo: settings.storeLogo || '',
      supportEmail: settings.supportEmail,
      supportPhone: settings.supportPhone,
      currency: settings.currency,
      storeAvailable: settings.storeAvailable ?? true,
      maintenanceMode: settings.maintenanceMode ?? false,
      deliveryFee: settings.deliveryFee,
      freeDeliveryThreshold: settings.freeDeliveryThreshold,
      expressEtaMinutes: settings.expressEtaMinutes,
      minimumOrderAmount: settings.minimumOrderAmount,
      autoDiscountThreshold: settings.autoDiscountThreshold,
      autoDiscountAmount: settings.autoDiscountAmount,
      taxRate: settings.taxRate,
      taxIncludedInPrice: settings.taxIncludedInPrice,
      serviceableCities: settings.serviceableCities,
      deliverySlots: (settings.deliverySlots || []).filter((s) => s.active),
    },
  });
});
