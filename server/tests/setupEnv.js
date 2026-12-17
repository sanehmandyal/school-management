process.env.NODE_ENV = 'test';
process.env.JWT_ACCESS_SECRET ||= 'test-only-secret-that-is-long-enough-0123456789';
process.env.AUTH_RATE_LIMIT ||= '1000';
