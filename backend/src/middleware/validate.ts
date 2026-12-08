import type { NextFunction, Request, Response } from 'express';
import type Joi from 'joi';
import { ValidationError } from '../utils/errors.js';

type Source = 'body' | 'query' | 'params';

export function validate(schema: Joi.AnySchema, source: Source = 'body') {
  return (req: Request, _res: Response, next: NextFunction) => {
    const { error, value } = schema.validate(req[source], {
      abortEarly: false,
      stripUnknown: true,
    });
    if (error) {
      return next(
        new ValidationError(
          'Validation failed',
          error.details.map((d) => ({ path: d.path.join('.'), message: d.message })),
        ),
      );
    }
    req[source] = value;
    next();
  };
}
