# TTA Cart repository 2

Checks that a signed-in TTA Cart shopper can add the red shirt and find it in the cart. The test imports its fixtures and assertions from `@tta/tta-cart-common`, installed from the private Nexus registry.

From this repository, use the lab's read-only npm configuration to install dependencies and run the test.

```sh
npm ci --userconfig=../.local/reader.npmrc
npx playwright install chromium
npm test
```

For a separate checkout, point `--userconfig` at your own reader configuration. The registry URL for the `@tta` scope is in `.npmrc`. Run `npm test -- --list` to see the scenario and `npx playwright show-report` to open the latest report.
