# TTACart login sharding across four Jenkins agents

**Plan date** December 3, 2026 (IST)

The Jenkins controller schedules four parallel branches using the agents already connected to it. Each agent runs one Chromium shard with `--workers=1`. After all four finish, machine 1 merges the blob reports and Jenkins archives both the standard Playwright HTML report and the TTA custom report. The controller coordinates the job and artifact transfer. [Jenkins nodes and agents](https://www.jenkins.io/doc/book/managing/nodes/) · [Playwright sharding](https://playwright.dev/docs/test-sharding)

## Agent mapping

Use each machine’s unique Jenkins label in the pipeline. `machine-4` is a placeholder for the fourth connected agent. The IP addresses stay in the existing Jenkins agent configuration.

| Jenkins agent label in the example | Shard argument | Expected login spec numbers |
| --- | --- | --- |
| `machine-1` | `--shard=1/4` | 1, 10, 11 |
| `machine-2` | `--shard=2/4` | 12, 2, 3 |
| `machine-3` | `--shard=3/4` | 4, 5, 6 |
| `machine-4` | `--shard=4/4` | 7, 8, 9 |

## Prepare the agents

- Confirm all four Linux agents are online, each has an available Jenkins executor, and each can reach `https://app.thetestingacademy.com`. Make the same Node.js version available on the Jenkins agent’s `PATH` on all four machines. Node.js 24 LTS is an example.
- Configure a Pipeline from SCM or a Multibranch Pipeline for the repository. The revision Jenkins checks out must contain the 12 numbered login specs, the `testMatch` entry that discovers them, the lockfile, and the TTA custom reporter. The example checks out that revision once and transfers the same source snapshot to every shard.
- In a checkout of that revision, run these commands on each Linux agent using the account that runs Jenkins jobs. The browser and OS dependencies need to match the lockfile’s Playwright version, currently `1.64.1`. If the agent account cannot install system packages, have the machine administrator provision them with `playwright install-deps chromium`. [Playwright browser installation](https://playwright.dev/docs/browsers)

```bash
node --version
npm --version
npm ci --include=dev --ignore-scripts --no-audit --no-fund
./node_modules/.bin/playwright install --with-deps chromium
```

## Pipeline example

Jenkins runs `sh` directly on each assigned agent. It uses `stash` and `unstash` to move the source and four uniquely named blob reports within the build. The merge uses the checked-out Playwright config to resolve test paths even if the four Jenkins workspaces have different absolute paths. [Jenkins Pipeline steps](https://www.jenkins.io/doc/pipeline/steps/workflow-basic-steps/) · [Playwright merge command](https://playwright.dev/docs/test-sharding#merge-reports-cli)

```groovy
def agents = ['machine-1', 'machine-2', 'machine-3', 'machine-4']

stage('Prepare test source') {
    node(agents[0]) {
        dir("source-${env.BUILD_NUMBER}") {
            checkout scm
            sh 'git rev-parse HEAD'
            stash name: 'playwright-source',
                includes: 'package.json,package-lock.json,tsconfig.json,playwright.config.ts,src/**',
                excludes: '**/.env*,**/.npmrc*'
        }
    }
}

def branches = [:]
for (int index = 0; index < agents.size(); index++) {
    def shard = index + 1
    def agentLabel = agents[index]
    branches["Shard ${shard}".toString()] = {
        node(agentLabel) {
            dir("shard-${env.BUILD_NUMBER}-${shard}") {
                unstash 'playwright-source'
                withEnv(["SHARD_INDEX=${shard}"]) {
                    sh 'npm ci --include=dev --ignore-scripts --no-audit --no-fund'
                    sh './node_modules/.bin/playwright install chromium'
                    def status = sh(returnStatus: true, script: '''
                        export CI=1
                        export BASE_URL=https://app.thetestingacademy.com
                        export PLAYWRIGHT_BLOB_OUTPUT_FILE="$PWD/artifacts/blobs/report-$SHARD_INDEX.zip"
                        ./node_modules/.bin/playwright test src/tests/e2e-shard \\
                            --project=chromium --workers=1 --retries=0 \\
                            --reporter=line,blob --shard="$SHARD_INDEX/4"
                    ''')
                    if (sh(returnStatus: true, script: 'test -s "artifacts/blobs/report-$SHARD_INDEX.zip"') != 0) {
                        error("Shard ${shard} on ${agentLabel} did not produce a blob report.")
                    }
                    writeFile file: "artifacts/shard-${shard}.exit", text: "${status}\n"
                }
                stash name: "shard-${shard}",
                    includes: "artifacts/blobs/report-${shard}.zip,artifacts/shard-${shard}.exit"
            }
        }
    }
}

stage('Run four login shards') {
    parallel branches
}

stage('Merge and archive reports') {
    node(agents[0]) {
        dir("merge-${env.BUILD_NUMBER}") {
            unstash 'playwright-source'
            (1..4).each { shard -> unstash "shard-${shard}" }
            sh '''
                set -eu
                npm ci --include=dev --ignore-scripts --no-audit --no-fund
                suite_root="$PWD"
                mkdir -p merged
                cd merged
                export TZ=Asia/Kolkata
                export PLAYWRIGHT_HTML_OUTPUT_DIR="$PWD/html"
                export PLAYWRIGHT_HTML_OPEN=never
                "$suite_root/node_modules/.bin/playwright" merge-reports \\
                    --config="$suite_root/playwright.config.ts" \\
                    --reporter="html,$suite_root/src/utils/CustomReporter.ts" \\
                    "$suite_root/artifacts/blobs"
                test -s html/index.html
                test -s tta-report/index.html
                tar -czf ../ttacart-reports.tar.gz html tta-report
            '''
            archiveArtifacts artifacts: 'ttacart-reports.tar.gz,artifacts/shard-*.exit'

            def failedShards = (1..4).findAll { shard ->
                readFile("artifacts/shard-${shard}.exit").trim() != '0'
            }
            if (failedShards) {
                error("Tests failed in shards ${failedShards}. See the archived reports.")
            }
        }
    }
}
```

A shard that reports a test failure still transfers its archive. Jenkins marks the build failed after publishing the merged reports. If a shard cannot produce a blob, its branch fails and the merge stops with the incomplete shard identified in its console log.

## Check the first Jenkins run

1. In the parallel console logs, confirm Jenkins used four distinct agents and that every shard reports `Running 3 tests using 1 worker` with its own shard number.
2. Download `ttacart-reports.tar.gz` from the Jenkins build artifacts, extract it, and open `tta-report/index.html` for the custom report or `html/index.html` for the standard report. Opening the extracted bundle locally keeps the reports interactive under Jenkins’ default restrictions on archived HTML. [Jenkins archived content](https://www.jenkins.io/doc/book/security/user-content/)
3. Confirm both reports list all 12 login tests once. In the custom report, expand a result and verify its screenshot, video, and trace links.

```bash
tar -xzf ttacart-reports.tar.gz
open tta-report/index.html  # macOS
```
