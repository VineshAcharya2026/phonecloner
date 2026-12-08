import Joi from 'joi';

const deviceDetails = {
  deviceName: Joi.string().min(1).max(120).required(),
  model: Joi.string().max(120).allow('', null),
  manufacturer: Joi.string().max(120).allow('', null),
  osVersion: Joi.string().max(60).allow('', null),
  appVersion: Joi.string().max(60).allow('', null),
};

export const registerDeviceSchema = Joi.alternatives().try(
  Joi.object({
    ...deviceDetails,
    token: Joi.string().min(6).max(128).required(),
    deviceFingerprintHash: Joi.string().max(128).allow('', null),
    preferredRole: Joi.string().valid('source', 'destination'),
  }),
  Joi.object({
    ...deviceDetails,
    pairingToken: Joi.string().min(32).max(256).required(),
    role: Joi.string().valid('source', 'destination').required(),
    platform: Joi.string().max(40).default('android'),
    deviceFingerprint: Joi.string().max(256).allow('', null),
  }),
);

export const pairingTokenSchema = Joi.object({
  role: Joi.string().valid('join', 'destination').required(),
});

export const permissionsSchema = Joi.object({
  permissions: Joi.object().pattern(
    Joi.string(),
    Joi.string().valid('granted', 'denied', 'unavailable', 'pending'),
  ).required(),
});

export const categoriesSchema = Joi.object({
  categories: Joi.array()
    .items(
      Joi.string().valid(
        'contacts',
        'photos',
        'videos',
        'documents',
        'audio',
        'sms',
        'call_history',
      ),
    )
    .min(1)
    .required(),
});

export const progressSchema = Joi.object({
  progress: Joi.object().required(),
  item: Joi.object({
    itemKey: Joi.string().required(),
    category: Joi.string().required(),
    displayName: Joi.string().required(),
    status: Joi.string().valid('queued', 'transferring', 'completed', 'failed', 'skipped').required(),
    sizeBytes: Joi.number().integer().min(0),
    mimeType: Joi.string().allow('', null),
    errorMessage: Joi.string().allow('', null),
    metadata: Joi.object(),
  }),
});

export const itemsSchema = Joi.object({
  items: Joi.array()
    .items(
      Joi.object({
        itemKey: Joi.string().max(512).required(),
        category: Joi.string()
          .valid('contacts', 'photos', 'videos', 'documents', 'audio', 'sms', 'call_history')
          .required(),
        displayName: Joi.string().max(512).required(),
        status: Joi.string()
          .valid('queued', 'transferring', 'completed', 'failed', 'skipped')
          .default('queued'),
        sizeBytes: Joi.number().integer().min(0).default(0),
        mimeType: Joi.string().max(255).allow('', null),
        errorMessage: Joi.string().max(1000).allow('', null),
        metadata: Joi.object(),
      }),
    )
    .max(1000)
    .required(),
});
