import Joi from 'joi';

const email = Joi.string().email({ tlds: { allow: false } }).required();

export const registerSchema = Joi.object({
  email,
  password: Joi.string().min(10).max(128).required(),
  fullName: Joi.string().min(2).max(120).required(),
});

export const loginSchema = Joi.object({
  email,
  password: Joi.string().required(),
});

export const refreshSchema = Joi.object({
  refreshToken: Joi.string().required(),
});
