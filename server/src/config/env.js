import 'dotenv/config';

const required = (name) => {
  const value = process.env[name];
  if (!value) throw new Error(`Missing required environment variable ${name}`);
  return value;
};

const nodeEnv = process.env.NODE_ENV || 'development';
const jwtSecret = required('JWT_ACCESS_SECRET');
if (jwtSecret.length < 32) throw new Error('JWT_ACCESS_SECRET must be at least 32 characters');

export const env = Object.freeze({
  nodeEnv,
  isProd: nodeEnv === 'production',
  port: Number(process.env.PORT || 4000),
  mongoUri: process.env.MONGODB_URI,
  jwtSecret,
  accessTtlSeconds: Number(process.env.ACCESS_TOKEN_TTL_SECONDS || 900),
  refreshTtlDays: Number(process.env.REFRESH_TOKEN_TTL_DAYS || 7),
  trustProxy: Number(process.env.TRUST_PROXY || 0),
  authRateLimit: Number(process.env.AUTH_RATE_LIMIT || 30),
});
