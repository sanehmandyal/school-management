# Environment variables (server)

| Name | Required | Default | Purpose |
|---|---|---|---|
| MONGODB_URI | yes | | Atlas or replica-set connection string (transactions need a replica set) |
| JWT_ACCESS_SECRET | yes | | Random, 32+ characters. Changing it expires all access tokens |
| NODE_ENV | in production | development | `production` sets the Secure cookie flag |
| PORT | no | 4000 | |
| ACCESS_TOKEN_TTL_SECONDS | no | 900 | |
| REFRESH_TOKEN_TTL_DAYS | no | 7 | |
| TRUST_PROXY | behind a proxy | 0 | Number of proxy hops |
| AUTH_RATE_LIMIT | no | 30 | Login and password attempts per IP per 15 minutes; registrations per hour |
| SUPER_ADMIN_EMAIL, SUPER_ADMIN_PASSWORD, SUPER_ADMIN_NAME | setup only | | Read by `create-super-admin`; do not leave set |
| MONGODB_TEST_URI | tests only | | Database name must end in `_test`; it is dropped |

Never commit `.env`. The client needs no variables.
