import { AppError } from '../utils/errors.js';

// Parsed, typed input lands in req.input. Handlers never read req.body directly.
export const validate = (schema, source = 'body') => (req, _res, next) => {
  const result = schema.safeParse(req[source] ?? {});
  if (!result.success) {
    const details = result.error.issues.map((i) => ({ field: i.path.join('.'), message: i.message }));
    return next(new AppError(422, 'VALIDATION_FAILED', 'Please check the highlighted fields', details));
  }
  req.input = result.data;
  next();
};
