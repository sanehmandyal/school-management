import { Router } from 'express';
import { rateLimit } from 'express-rate-limit';
import { env } from '../config/env.js';
import { validate } from '../middleware/validate.js';
import { publicRegistrationSchema } from '../validators.js';
import { createSchoolWithPrincipal } from '../services/schoolService.js';
import { User } from '../models/index.js';
import { audit } from '../utils/http.js';

export const publicRouter = Router();

const limiter = rateLimit({ windowMs: 60 * 60_000, limit: env.authRateLimit, standardHeaders: 'draft-8', legacyHeaders: false });

publicRouter.post('/registrations', limiter, validate(publicRegistrationSchema), async (req, res) => {
  try {
    // Prevent duplicate spam registrations using the same principal phone number.
    const phoneTaken = await User.findOne({ phone: req.input.principal.phone }).setOptions({ crossTenant: true }).select('_id').lean();
    if (!phoneTaken) {
      const { website_hp: _hp, ...payload } = req.input;
      const { school } = await createSchoolWithPrincipal({ ...payload, source: 'self_registration', status: 'pending' });
      await audit(req, 'school.registration_submitted', { schoolId: school._id, targetType: 'School', targetId: school._id });
    }
  } catch (error) {
    // Same answer for a duplicate email, so this form cannot be used to discover accounts.
    if (error.code !== 'EMAIL_IN_USE') throw error;
  }
  res.status(202).json({ message: 'Registration received. The platform administrator will contact you after review.' });
});
