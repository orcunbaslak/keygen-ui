# Live tests

Tests in this folder run against a real Keygen server and are skipped unless
`KEYGEN_TEST_URL` is set, so `pnpm test` stays offline by default.

They create a throwaway product with its own policies and licenses and delete
the product afterwards. Use a test install, never production.

| Variable | Meaning |
| --- | --- |
| `KEYGEN_TEST_URL` | API base, e.g. `http://127.0.0.1:3998/v1` |
| `KEYGEN_TEST_HOST` | Optional. The `KEYGEN_HOST` to present when the URL is an IP or service name (sent with `X-Forwarded-Proto: https`, as the dashboard's proxy does) |
| `KEYGEN_TEST_EMAIL`, `KEYGEN_TEST_PASSWORD` | An admin user |
| `KEYGEN_TEST_ACCOUNT_ID` | Only for a multiplayer install; leave unset for singleplayer |

For example, a local Keygen CE (`keygen/api` image) published on port 3998:

```sh
KEYGEN_TEST_URL=http://127.0.0.1:3998/v1 KEYGEN_TEST_HOST=api.keygen.localhost \
KEYGEN_TEST_EMAIL=admin@example.com KEYGEN_TEST_PASSWORD=... \
pnpm exec vitest run tests/live
```

`KEYGEN_HOST` needs at least three labels (e.g. `api.keygen.localhost`):
Keygen derives its domain from the last two and routes the API on the
subdomain; a bare `localhost` stops it booting.

Run these after changing the Keygen image tag: they check that every license
action the dashboard offers is one Keygen accepts (`licenseActions`).
