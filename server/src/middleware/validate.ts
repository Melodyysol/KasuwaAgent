import type { NextFunction, Request, Response } from 'express';
import type { ZodTypeAny } from 'zod';

export function validateBody<T extends ZodTypeAny>(schema: T) {
  return (req: Request, _res: Response, next: NextFunction): void => {
    req.body = schema.parse(req.body);
    next();
  };
}

export function validateIdParam(paramName = 'id') {
  return (req: Request, res: Response, next: NextFunction): void => {
    const raw = req.params[paramName];
    const parsed = Number(raw);
    if (!Number.isInteger(parsed) || parsed <= 0) {
      res.status(400).json({
        error: {
          code: 'VALIDATION_ERROR',
          message: `Parameter "${paramName}" must be a positive integer.`,
        },
      });
      return;
    }
    next();
  };
}
