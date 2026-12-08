# Private npm packages for TTA Cart

Two independent Playwright projects install the same version of `@tta/tta-cart-common` from a private npm hosted repository in Sonatype Nexus. Each project owns its test, Playwright configuration, and lockfile.

| Folder | Responsibility |
| --- | --- |
| [tta-cart-common](tta-cart-common/) | Publishes the framework’s `LoginPage`, `InventoryPage`, `CartPage`, their fixtures, `UtilElementLocator`, scoped logger, and `visualStep`. |
| [repository-1](repository-1/) | Checks that a locked-out shopper sees the expected error and stays on the login page. |
| [repository-2](repository-2/) | Signs in, adds the red shirt, opens the cart, and checks the selected product. |

The shared module ships compiled JavaScript and TypeScript declarations. It declares `@playwright/test` as a peer dependency so the fixtures use the consumer’s test runner. Both consumers pin the package to `1.0.0`. Their `.npmrc` routes the `@tta` scope to Nexus. Public dependencies use the ordinary npm registry.

## Run the tests

From this folder, start the configured registry. These commands use Node.js 22, npm, and Docker Compose. A new Nexus volume also needs the one-time setup below.

```sh
docker compose up -d
export NPM_CONFIG_USERCONFIG="$PWD/.local/reader.npmrc"

(cd repository-1 && npm ci && npx playwright install chromium && npm test)
(cd repository-2 && npm ci && npm test)
```

Chromium is installed once and shared by both runners on the same machine. The tests open the TTA Cart practice site at `https://app.thetestingacademy.com/playwright/ttacart/`. To test another deployment with the same routes, export `BASE_URL` with its origin. The example uses the practice site's demo credentials. Set `TTA_SECRET` to change the password and `STANDARD_USER` to change the shopper for repository 2.

## Provision a fresh registry

1. Run `docker compose up -d`. Open [Nexus on localhost](http://127.0.0.1:4873) once it finishes starting. The named volume keeps the configuration and published versions through container restarts. Use `docker compose stop` to stop the lab.
2. Sign in as `admin`. The initial password is available locally with `docker compose exec nexus cat /nexus-data/admin.password`. Complete the Community Edition agreement and required telemetry acknowledgment as an authorized administrator. If you change the admin password, provide the updated value to the next command through the `NEXUS_ADMIN_PASSWORD` environment variable. [Sonatype onboarding](https://help.sonatype.com/en/ce-onboarding.html)
3. Run `python3 scripts/configure-nexus.py`. It creates the hosted `tta-npm` repository with anonymous access disabled and redeployment disabled. It creates a publisher account and a read-only account. Their path-scoped npm credentials are stored in the ignored `.local/` directory with owner-only permissions.
4. Publish the first version from this folder. The package’s `prepack` script compiles it, and `publishConfig.registry` points to the local Nexus repository.

```sh
(cd tta-cart-common && npm ci && npm publish --userconfig=../.local/publisher.npmrc)
(cd repository-1 && npm view @tta/tta-cart-common@1.0.0 dist.tarball --userconfig=../.local/reader.npmrc)
```

The publish command is for a fresh registry. If version `1.0.0` already exists, go straight to running the tests.

## Release a change to the common package

For a backward-compatible fix, run the following from this folder. Use the newly published version in each consumer and commit its updated manifest and lockfile. Teams can upgrade the two repositories independently.

```sh
(cd tta-cart-common && npm version patch --no-git-tag-version && npm publish --userconfig=../.local/publisher.npmrc)
(cd repository-1 && npm install --save-dev --save-exact @tta/tta-cart-common@1.0.1 --userconfig=../.local/reader.npmrc && npm test)
```

## Use a company Nexus server

The Compose instance listens on loopback. For colleagues or CI on another host, use your team's HTTPS Nexus URL in each project's `@tta:registry` setting and in the publisher's `publishConfig.registry`. Publish the package there and regenerate the consumer lockfiles against that registry so the resolved tarball URLs match it. Supply a reader credential for installs and a publisher credential for releases using a path-scoped npm user configuration or your CI secret store. [Sonatype npm authentication](https://help.sonatype.com/en/npm-security.html)
