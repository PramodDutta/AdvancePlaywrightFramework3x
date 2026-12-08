# Publish shared Playwright code to a private npm registry

Two Playwright repositories need the same TTA Cart login and cart code. A maintainer publishes `@tta/tta-cart-common` once. Each repository installs a specific version, runs its own browser test, and decides when to upgrade.

![Shared TypeScript is built and published to Docker Nexus. Two repositories install the package with read-only credentials.](diagrams/tta-cart-nexus-flow.png)

**Choose a starting point.** For a laptop, follow [Local Docker](#local-docker). For a remote registry, choose [AWS EC2](#aws-ec2) or [DigitalOcean](#digitalocean), then follow [Configure the cloud host](#configure-the-cloud-host). All three paths use the same [publish and install workflow](#publish-and-install). The local lab was tested with Node.js 22, npm 10, Playwright 1.64.1, and Nexus 3.98.3. The cloud paths are deployment instructions.

## Local Docker

**1. Open the lab.** Start at the root of `AdvancePlaywrightFramework3x`. The examples use Bash on macOS or Linux. Keep this shell for the npm commands so the paths remain available.

```bash
cd private-npm-nexus
LAB="$PWD"
PKG='@tta/tta-cart-common'
REGISTRY='http://127.0.0.1:4873/repository/tta-npm/'
READER="$LAB/.local/reader.npmrc"
PUBLISHER="$LAB/.local/publisher.npmrc"

docker version
docker compose version
python3 --version
node --version
npm --version
```

**2. Start the container.** If Docker Desktop is stopped on your Mac, start it with `docker desktop start`. Compose maps port `4873` on loopback to port `8081` in the container. The named volume mounts at `/nexus-data` and holds the repository database and package files. [Compose file](../private-npm-nexus/compose.yaml)

```bash
docker compose up -d
docker compose ps
docker compose logs --tail=30 nexus
curl -fsS -o /dev/null -w 'Nexus HTTP %{http_code}\n' \
  http://127.0.0.1:4873/service/rest/v1/status
```

Wait for HTTP `200`. On a fresh volume, sign in at [local Nexus](http://127.0.0.1:4873) as `admin`. Read the initial password in your terminal.

```bash
docker compose exec -T nexus cat /nexus-data/admin.password
```

**3. Configure the hosted npm repository.** In the initial wizard, set the admin password, complete the Community Edition agreement and telemetry acknowledgment, and keep anonymous access disabled. If the initial password file is gone, use the password set during onboarding. The following prompt reads it without echoing it or saving it in shell history. [Sonatype onboarding](https://help.sonatype.com/en/ce-onboarding.html)

```bash
read -rsp 'Current Nexus admin password: ' NEXUS_ADMIN_PASSWORD
echo
export NEXUS_ADMIN_PASSWORD
python3 scripts/configure-nexus.py
unset NEXUS_ADMIN_PASSWORD
```

The script creates the hosted repository `tta-npm` with immutable versions. `tta-npm-publisher` can read and publish. `tta-npm-reader` can browse and download. The script writes separate, path-scoped npm configurations under the ignored `.local/` directory. Keep those files private. The checked-in project `.npmrc` files contain only the `@tta` registry route. On the configured lab you can go straight to the install and version checks. [Provisioning script](../private-npm-nexus/scripts/configure-nexus.py) · [Sonatype npm authentication](https://help.sonatype.com/en/npm-security.html)

## AWS EC2

1. In **EC2 → Launch instance**, select Canonical Ubuntu Server 24.04 LTS, choose an SSH key pair and a public subnet, and attach encrypted EBS storage. For this single-node example, a `t3.xlarge` provides 4 vCPUs and 16 GiB of memory. A 100 GiB `gp3` root volume is a starting allocation for a small lab. Size storage for your retention period and enable snapshots. [EC2 launch instructions](https://docs.aws.amazon.com/AWSEC2/latest/UserGuide/EC2_GetStarted.html) · [Sonatype sizing](https://help.sonatype.com/en/sonatype-nexus-repository-system-requirements.html)
2. In the instance security group, allow inbound TCP `22` from your admin IP or VPN range. Leave the Nexus ports `4873` and `8081` closed to inbound traffic. Allow outbound access for OS updates, Docker image pulls and required Nexus services.
3. Allocate an Elastic IP and associate it with the instance. On your workstation, set the SSH destination below. If you use a dedicated key, add it to your SSH agent first. Continue at **Configure the cloud host**. [Elastic IP addresses](https://docs.aws.amazon.com/AWSEC2/latest/UserGuide/elastic-ip-addresses-eip.html)

```bash
ssh-add ~/.ssh/your-ec2-key.pem
NEXUS_SSH='ubuntu@YOUR_ELASTIC_IP'
ssh "$NEXUS_SSH" 'hostname; df -h /'
```

## DigitalOcean

1. In **Create → Droplets**, choose Ubuntu 24.04 LTS and a region near your developers or CI runners. Select a plan with 4 vCPUs, 16 GiB of memory and enough SSD space for your packages. Add your SSH key and enable backups. The example keeps the Docker volume on the Droplet disk. [Create a Droplet](https://docs.digitalocean.com/products/droplets/how-to/create/)
2. In **Networking → Firewalls**, attach a firewall to the Droplet. Allow inbound TCP `22` from your admin IP or VPN range, keep `4873` and `8081` closed, and allow outbound traffic. Assign a Reserved IP if the registry hostname needs to survive a Droplet replacement. [Cloud firewalls](https://docs.digitalocean.com/products/networking/firewalls/how-to/create/) · [Reserved IPs](https://docs.digitalocean.com/products/networking/reserved-ips/how-to/create/)
3. Use the initial SSH account or the sudo-enabled account created during setup. Set your workstation SSH destination, then continue below. [DigitalOcean Ubuntu setup](https://docs.digitalocean.com/products/droplets/getting-started/recommended-droplet-setup/)

```bash
NEXUS_SSH='root@YOUR_DROPLET_IP'
ssh "$NEXUS_SSH" 'hostname; df -h /'
```

## Configure the cloud host

**1. Copy the two server inputs.** Run these commands on your **workstation**, from `private-npm-nexus/`. The server generates its own data and credentials.

```bash
ssh "$NEXUS_SSH" 'mkdir -p ~/tta-nexus/scripts'
scp compose.yaml "$NEXUS_SSH:tta-nexus/"
scp scripts/configure-nexus.py "$NEXUS_SSH:tta-nexus/scripts/"
ssh "$NEXUS_SSH"
```

**2. Install Docker and start Nexus on the VM.** These commands use Docker's Ubuntu apt repository on a fresh Ubuntu 24.04 host. The Compose override lets Docker restart Nexus after a reboot. [Docker Engine for Ubuntu](https://docs.docker.com/engine/install/ubuntu/)

```bash
sudo apt-get update
sudo apt-get install -y ca-certificates curl python3
sudo install -d -m 0755 /etc/apt/keyrings
sudo curl -fsSL https://download.docker.com/linux/ubuntu/gpg -o /etc/apt/keyrings/docker.asc
sudo chmod a+r /etc/apt/keyrings/docker.asc
arch=$(dpkg --print-architecture)
echo "deb [arch=$arch signed-by=/etc/apt/keyrings/docker.asc] https://download.docker.com/linux/ubuntu noble stable" |
  sudo tee /etc/apt/sources.list.d/docker.list >/dev/null
sudo apt-get update
sudo apt-get install -y docker-ce docker-ce-cli containerd.io docker-buildx-plugin docker-compose-plugin
sudo systemctl enable --now docker

cd ~/tta-nexus
cat > compose.override.yaml <<'YAML'
services:
  nexus:
    restart: unless-stopped
YAML
sudo docker compose up -d
sudo docker compose ps
sudo docker compose logs --tail=30 nexus
curl -fsS -o /dev/null -w '%{http_code}\n' http://127.0.0.1:4873/service/rest/v1/status
```

**3. Complete onboarding privately.** Once the status check returns `200`, read the initial password **on the VM** with `sudo docker compose exec -T nexus cat /nexus-data/admin.password`. In a second **workstation** terminal where `NEXUS_SSH` is set, open this tunnel. Port `14873` lets you keep your laptop lab running at the same time.

```bash
ssh -N -o ExitOnForwardFailure=yes -L 127.0.0.1:14873:127.0.0.1:4873 "$NEXUS_SSH"
```

Sign in at `http://127.0.0.1:14873` in your workstation browser and complete the wizard. Back in the **VM** shell at `~/tta-nexus`, run the `read`, `export`, `python3 scripts/configure-nexus.py` and `unset` commands from local step 3. With the current password supplied, the script connects directly to Nexus on the VM's loopback address. It creates `~/tta-nexus/.local/reader.npmrc` and `publisher.npmrc` for this instance.

**4. Give the team an HTTPS package endpoint.** For the example below, create a public DNS A record for a hostname you control pointing at the VM's static IP. Open TCP `80` and `443` in the EC2 security group or DigitalOcean firewall for certificate validation and HTTPS access. Caddy will expose only the npm repository path. Administration continues through the SSH tunnel. For an internal-only domain, use your organization's TLS ingress and trusted certificate. [Caddy automatic HTTPS](https://caddyserver.com/docs/automatic-https) · [Caddy reverse proxy](https://caddyserver.com/docs/caddyfile/directives/reverse_proxy)

On the **VM**, replace the example hostname before running. The proxy joins the same Compose network as Nexus and persists its certificates in a Docker volume.

```bash
cd ~/tta-nexus
NEXUS_FQDN='npm.your-company.example'
cat > Caddyfile <<EOF
$NEXUS_FQDN {
    handle /repository/tta-npm/* {
        reverse_proxy nexus:8081
    }
    handle {
        respond 404
    }
}
EOF
cat > compose.https.yaml <<'YAML'
services:
  caddy:
    image: caddy:2
    restart: unless-stopped
    ports: ["80:80", "443:443"]
    volumes:
      - ./Caddyfile:/etc/caddy/Caddyfile:ro
      - caddy-data:/data
      - caddy-config:/config
volumes:
  caddy-data:
  caddy-config:
YAML
sudo docker compose -f compose.yaml -f compose.override.yaml -f compose.https.yaml up -d
sudo docker compose -f compose.yaml -f compose.override.yaml -f compose.https.yaml logs --tail=30 caddy
curl -sS -o /dev/null -w '%{http_code}\n' "https://$NEXUS_FQDN/repository/tta-npm/"
```

The registry directory can return a landing page. Verify access to the actual tarball after publishing using the anonymous download check below. The hostname root returns `404` by design. Keep DNS and the certificate volume available for renewal. For a recoverable lab, back up the complete Nexus data volume and protect the credential files separately. Stop Nexus before taking a cold VM-disk snapshot, then start it again.

**5. Route the npm clients to HTTPS.** On the **workstation**, from `private-npm-nexus/`, set the cloud hostname. Use a checkout dedicated to the cloud registry if you also use the local lab. The following edits set both the scoped install route and the publisher's default destination.

```bash
LAB="$PWD"
PKG='@tta/tta-cart-common'
NEXUS_FQDN='npm.your-company.example'
REGISTRY="https://$NEXUS_FQDN/repository/tta-npm/"
for project in tta-cart-common repository-1 repository-2; do
  (cd "$LAB/$project" && npm config set "@tta:registry=$REGISTRY" --location=project)
done
(cd "$LAB/tta-cart-common" && npm pkg set "publishConfig.registry=$REGISTRY")
```

On a **release maintainer's workstation**, use SSH to obtain the two generated credentials and scope them to the HTTPS hostname. The pipeline writes the credential directly to a private file. For a developer or install-only CI runner, provision only the reader configuration. Keep it in a secret store or ignored directory.

```bash
umask 077
mkdir -p "$LAB/.local"
set -o pipefail
for role in reader publisher; do
  ssh "$NEXUS_SSH" "cat tta-nexus/.local/$role.npmrc" |
    sed "s|^//127\\.0\\.0\\.1:4873/|//$NEXUS_FQDN/|" > "$LAB/.local/cloud-$role.npmrc" || break
done
READER="$LAB/.local/cloud-reader.npmrc"
PUBLISHER="$LAB/.local/cloud-publisher.npmrc"
```

## Publish and install

**1. Decide what belongs in TTA Common.** Start with a behavior that both repositories should get from one release. For example, if the login button selector changes, both teams should benefit from one `LoginPage` fix. Each team still owns the assertion that defines success for its scenario.

| Put it here | Examples from this framework | Decision |
| --- | --- | --- |
| `tta-cart-common/src/pages/` | `BasePage`, `LoginPage`, `InventoryPage`, `CartPage` | Encapsulate selectors and actions shared across TTA Cart tests. |
| `tta-cart-common/src/utils/` | `UtilElementLocator`, `logger`, `visualSteps` | Include reusable behavior and the runtime dependencies it needs. The logger uses `winston`. |
| `tta-cart-common/src/index.ts` | `test`, `expect`, page-object fixtures and selected helpers | This is the public import surface. Use package-relative imports so the built code works outside the framework. Keep Playwright as a peer dependency to share the consumer's runner. |
| Each consumer | Scenario assertions, `tests/`, `playwright.config.ts`, base URL, test data and lockfile | These can change independently for each team. |
| Registry or CI secret store | Admin password, publisher and reader credentials | The tarball contains compiled `dist/`, type declarations and npm metadata. Credentials, reports and screenshots stay outside it. |

**2. Build and publish the first version to an empty hosted repository.** Use the `REGISTRY`, `READER` and `PUBLISHER` variables from the deployment you selected. Run the commands on the **workstation**. Check that both printed registry URLs match your intended destination.

```bash
cd "$LAB/tta-cart-common"
npm config get @tta:registry
npm pkg get publishConfig.registry
npm ci --no-audit
npm run build
npm pack --dry-run
npm view "$PKG@1.0.0" version --registry="$REGISTRY" --userconfig="$READER"
```

If the lookup returns `1.0.0`, use the published copy. On a fresh registry, an authenticated `E404` for that version is expected. Publish once, then query Nexus as the reader. A `401` or `403` calls for fixing credentials before proceeding.

```bash
npm publish --registry="$REGISTRY" --userconfig="$PUBLISHER"
npm view "$PKG@1.0.0" dist.tarball dist.integrity --registry="$REGISTRY" --userconfig="$READER"
```

**3. Install and run the consumers.** Each repository pins its own version and tarball URL. The checked-in lockfiles initially point to local Nexus. For a **new cloud checkout**, after publishing `1.0.0` there, re-resolve only the private dependency so future `npm ci` runs use the cloud URL. Review the lockfile diff and confirm `resolved` uses your HTTPS host.

```bash
# Only when moving existing local lockfiles to the cloud registry
for project in repository-1 repository-2; do
  (
    cd "$LAB/$project" &&
    npm uninstall --save-dev "$PKG" --userconfig="$READER" --no-audit &&
    npm install --save-dev --save-exact "$PKG@1.0.0" --userconfig="$READER" --no-audit &&
    node -p "require('./package-lock.json').packages['node_modules/@tta/tta-cart-common'].resolved"
  ) || break
done
```

Run a clean install and the live tests on the workstation. The two repositories on one workstation share the installed Chromium binary. A separate CI host needs its own browser installation.

```bash
(cd "$LAB/repository-1" && npm ci --userconfig="$READER" --no-audit && npx playwright install chromium && npm test)
(cd "$LAB/repository-2" && npm ci --userconfig="$READER" --no-audit && npm test)
```

Repository 1 should report one passing locked-out login test. Repository 2 should report one passing add-to-cart test. Use `npm test -- --list` inside either repository to check discovery without opening Chromium.

## Update a file and release another version

![Example release. Nexus holds versions 1.0.0 and 1.1.0. Repository 1 keeps its current pin while repository 2 upgrades.](diagrams/tta-cart-version-upgrade.png)

**1. Edit the source in the package.** For example, open `tta-cart-common/src/pages/CartPage.ts` and add this method inside `CartPage`. The class already imports `expect` and has an `itemRows` locator. Both callers can now use Playwright's retrying row-count assertion.

```ts
async expectItemCount(count: number): Promise<void> {
  await expect(this.itemRows).toHaveCount(count);
}
```

`CartPage` is already exported from `src/index.ts`. For a new public class or function, also export it there. Build again and inspect the declaration a consumer will see.

```bash
cd "$LAB/tta-cart-common"
npm run build
grep -n 'expectItemCount' dist/pages/CartPage.d.ts
npm pack --dry-run
```

**2. Choose a version and publish it.** A compatible fix takes a patch (`1.0.1`), a new public method takes a minor version (`1.1.0`), and a breaking change takes a major version (`2.0.0`). The example uses **minor**. Run the bump once. `npm version` updates the package manifest and lockfile, and `--no-git-tag-version` leaves the release commit under your control. [npm version](https://docs.npmjs.com/cli/v10/commands/npm-version/)

```bash
npm version minor --no-git-tag-version
VERSION=$(node -p "require('./package.json').version")
npm publish --registry="$REGISTRY" --userconfig="$PUBLISHER"
npm view "$PKG@$VERSION" version dist.integrity --registry="$REGISTRY" --userconfig="$READER"
```

If a publish is interrupted, look up that exact version first. If present, compare its `dist.integrity` to the `integrity` from `npm pack --dry-run --json` for the same source and version. Retry the publish only if the version is absent. A different artifact needs a new version because Nexus disables redeployment.

**3. Upgrade a consumer when it is ready.** In repository 2, install the new version and replace `await expect(page.getByTestId('inventory-item')).toHaveCount(1)` in `tests/add-to-cart.spec.ts` with `await cartPage.expectItemCount(1)`. Keep the separate assertion for the selected product. Run the test and review the changes.

```bash
cd "$LAB/repository-2"
npm install --save-dev --save-exact "$PKG@$VERSION" --userconfig="$READER" --no-audit
npm ls "$PKG" --depth=0
npm test
git diff -- package.json package-lock.json tests/add-to-cart.spec.ts
```

Commit the package source, manifest and lockfile together for the release. In the adopting repository, commit its test, manifest and lockfile together. Repository 1 continues to install `1.0.0` until its team updates its pin. To roll back a consumer, restore its last working test, manifest and lockfile from Git, then run `npm ci --userconfig="$READER"` and `npm test`.

## Check the module and troubleshoot

Run the registry queries inside a configured project, for example `cd "$LAB/repository-2"`. The `latest` tag is the publisher's default release. The installed version comes from the consumer's lockfile. [npm view](https://docs.npmjs.com/cli/v10/commands/npm-view/)

```bash
npm view "$PKG" versions --json --registry="$REGISTRY" --userconfig="$READER"
npm view "$PKG" dist-tags --json --registry="$REGISTRY" --userconfig="$READER"
npm view "$PKG@1.0.0" dist.tarball dist.integrity --registry="$REGISTRY" --userconfig="$READER"
npm ls "$PKG" @playwright/test
node -p "require('./package-lock.json').packages['node_modules/@tta/tta-cart-common'].resolved"
```

For the lab's original release, `versions` contains `1.0.0`, `latest` points to `1.0.0`, and both consumers resolve the tarball under `/repository/tta-npm/`. In the Nexus UI, use **Browse → tta-npm** to inspect the component. To verify privacy, get the tarball URL as the reader and request it once without credentials. Expect HTTP `401`.

```bash
TARBALL=$(npm view "$PKG@1.0.0" dist.tarball --registry="$REGISTRY" --userconfig="$READER")
curl -sS -o /dev/null -w 'anonymous download: %{http_code}\n' "$TARBALL"
```

**If the tarball returns HTTP `200`, anyone who can reach that endpoint can download the package.** This happened during a later check of the loopback lab, after the initial configuration had returned `401`. In Nexus, open **Administration → Security → Anonymous Access**, clear **Allow anonymous users to access the server**, and save. Alternatively, rerun the provisioning script on this dedicated instance with the current admin password. Repeat the tarball request and verify `401` before opening cloud access. [Sonatype anonymous access settings](https://help.sonatype.com/en/anonymous-access.html)

| Symptom | What to check |
| --- | --- |
| Connection refused or proxy `502` | On the Nexus host, run `docker compose ps` and `docker compose logs --tail=50 nexus`. Wait for the local `/service/rest/v1/status` check to return `200`. |
| Authenticated install returns `401` | Confirm `--userconfig` selects the reader file and its credential key matches the registry hostname, port and `/repository/tta-npm/` path. |
| Publishing is denied | Use the publisher file, check the hosted repository URL and complete Nexus onboarding. For an existing version, bump the release. |
| CI tries to connect to `127.0.0.1` | Inspect both the project `.npmrc` and the lockfile's `resolved` URL. Re-resolve the private dependency against HTTPS using the cloud migration commands. |
| TypeScript cannot see a new method | Inspect `dist/*.d.ts`, the public export and `npm ls @tta/tta-cart-common` in the consumer. A successful publish does not update its pin. |

For normal local shutdown, run `docker compose stop` in `private-npm-nexus/`. Run `docker compose up -d` to start it again with the same data. `docker compose down -v` deletes the named volume holding the registry and its packages.
