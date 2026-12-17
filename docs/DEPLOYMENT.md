# Deployment

One Node service serves both the API (`/api`) and the built frontend, so they share an origin. That is required: the refresh cookie is `SameSite=Strict` and no CORS headers are sent.

## Steps
1. Create a MongoDB Atlas cluster. Add a database user limited to this database, and allow only your host's IP addresses.
2. Set the variables in [ENVIRONMENT.md](ENVIRONMENT.md) on your host. Use `NODE_ENV=production`, which makes the cookie HTTPS-only.
3. Build and run with the `Dockerfile`, or:
   ```bash
   (cd client && npm ci && npm run build)
   (cd server && npm ci --omit=dev && npm start)
   ```
4. Create the first super admin once (see README).
5. Point the host's health check at `/api/health`.

Data lives in Atlas, so it survives restarts and redeployments.

## Before going live
- Run the integration tests.
- HTTPS only. Set `TRUST_PROXY` to the number of proxies, or rate limiting sees one shared IP.
- Rate-limit counters are in memory. With more than one instance, move them to a shared store such as Redis.
- Arrange an independent security review before storing children's records, and check your obligations under applicable data-protection law (in India, the DPDP Act).

## Backup and recovery
Turn on Atlas Cloud Backup with a retention period that suits you (availability depends on the cluster tier). Also keep an independent dump:

```bash
mongodump --uri="$MONGODB_URI" --gzip --archive="schoolos-$(date +%F).gz"
# restore into an empty database first, check it, then switch over
mongorestore --uri="$RESTORE_URI" --gzip --archive=schoolos-YYYY-MM-DD.gz
```

Dumps contain personal data and password hashes: encrypt them and restrict access. Practise a restore regularly.
