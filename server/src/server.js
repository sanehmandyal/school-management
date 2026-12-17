import mongoose from 'mongoose';
import { env } from './config/env.js';
import { connectDatabase } from './config/db.js';
import { createApp } from './app.js';

await connectDatabase(env.mongoUri);
const server = createApp().listen(env.port, () => console.log(`API listening on :${env.port}`));

for (const signal of ['SIGINT', 'SIGTERM']) {
  process.on(signal, () => server.close(() => mongoose.disconnect().then(() => process.exit(0))));
}
