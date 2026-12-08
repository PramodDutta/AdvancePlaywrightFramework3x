# TTACart login sharding with Docker

**Run date** December 3, 2026 (IST)

The 12 independent login tests in `src/tests/e2e-shard` ran against `https://app.thetestingacademy.com/playwright/ttacart/`. Four Docker containers ran concurrently with one Chromium worker each. Each container ran three tests, and all 12 passed.

## Commands executed

I checked the Playwright version in the lockfile, pulled its matching Noble image, and checked the script syntax and TypeScript compilation.

```bash
node -p 'require("./package-lock.json").packages["node_modules/@playwright/test"].version'
docker pull mcr.microsoft.com/playwright:v1.64.1-noble
bash -n scripts/run-e2e-shards.sh
./node_modules/.bin/tsc --noEmit
```

The lockfile returned `1.64.1`, and Docker confirmed the matching image was up to date. The image supplies the browsers and their system dependencies. The [Dockerfile](../docker/playwright.Dockerfile) installs the project packages with `npm ci` and checks that the installed Playwright version matches the image. [Playwright Docker documentation](https://playwright.dev/docs/docker) · [Microsoft Artifact Registry tag](https://mcr.microsoft.com/en-us/artifact/mar/playwright/tag/v1.64.1-noble)

I previewed each shard with `--list` to check the assignment without opening a browser.

```bash
for shard in 1 2 3 4; do
    CI=1 ./node_modules/.bin/playwright test src/tests/e2e-shard \
        --project=chromium --reporter=list --list --shard="$shard/4" || exit
done
```

I then ran the Docker workflow from the repository root.

```bash
bash scripts/run-e2e-shards.sh
```

## What the runner does

The [script](../scripts/run-e2e-shards.sh) creates a fresh run directory under `reports/` and builds one runner image. It uses that image for all four test containers and for the report merge.

```bash
docker build --file docker/playwright.Dockerfile --iidfile "$run_dir/image-id" .
```

The script starts this command in the background for each shard, then waits for all four. The image’s entrypoint runs Playwright, so `test` and the flags after it go directly to the runner.

```bash
docker run --rm --init --ipc=host --name "$container_name" --user "$container_user" \
    --mount "type=bind,source=$shard_dir,target=/results" \
    -e BASE_URL=https://app.thetestingacademy.com \
    -e PLAYWRIGHT_BLOB_OUTPUT_FILE=/results/blob/report.zip \
    "$image" test src/tests/e2e-shard --project=chromium --workers=1 \
    --retries=0 --reporter=line,blob --shard="$shard/$shard_count" \
    >"$shard_dir/run.log" 2>&1 &
```

`--shard` selects which tests the container receives. `--workers=1` controls concurrency inside that container, so its three tests run in sequence. The root config sets `fullyParallel: true`, and every numbered file has one test. Playwright assigns files in filename order, so `login-spec-10.ts` comes just after `login-spec-1.ts` in this run. [Playwright sharding documentation](https://playwright.dev/docs/test-sharding)

| Shard flag | Login spec numbers | Result | Playwright time |
| --- | --- | --- | --- |
| `--shard=1/4` | 1, 10, 11 | 3 passed | 3.9 s |
| `--shard=2/4` | 12, 2, 3 | 3 passed | 8.9 s |
| `--shard=3/4` | 4, 5, 6 | 3 passed | 4.3 s |
| `--shard=4/4` | 7, 8, 9 | 3 passed | 3.8 s |

Each test container mounts its own directory under `reports/` and writes a separate log and blob archive. The build context is limited to the source and configuration inputs in [`.dockerignore`](../.dockerignore), so the run uses the repository’s demo credential defaults and the explicit TTACart base URL. The script copies the archives into `blobs/` as `report-1.zip` through `report-4.zip`. The blob reports carry test results and attachments for the merge. [Playwright blob reporter documentation](https://playwright.dev/docs/test-reporters#blob-reporter)

A short-lived merge container starts after the four test containers finish. The current runner replays the four archives through Playwright’s HTML reporter and the framework’s TTA reporter in the same merge. The mounted working directory keeps both reports and their attachments on the host. [Playwright reporter merge behavior](https://playwright.dev/docs/api/class-reporter#merged-report-api-notes)

```bash
docker run --rm --network none --user "$container_user" --workdir /reports \
    --mount "type=bind,source=$run_dir,target=/reports" \
    -e TZ \
    -e PLAYWRIGHT_HTML_OUTPUT_DIR=/reports/html -e PLAYWRIGHT_HTML_OPEN=never \
    "$image" merge-reports --reporter=html,/work/src/utils/CustomReporter.ts /reports/blobs
```

If a shard fails but produces a blob report, the script still merges the reports and exits with an error to surface the test failure. If any blob is missing, it exits with an error and prints the path to the shard log.

## First run evidence

Docker recorded all four test container starts at **07:44:26 IST**, before the first one exited at **07:44:30 IST**. I checked the events with this command.

```bash
docker events --since 10m --until "$(date -u '+%Y-%m-%dT%H:%M:%SZ')" \
    --filter type=container --filter event=start --filter event=die \
    --format '{{.TimeNano}} {{.Action}} {{.Actor.Attributes.name}}' \
    | awk '$3 ~ /^e2e-shard-iREC8O-[1-4]$/'
```

I verified four valid blob archives, four logs reporting three passes with one worker each, and 12 distinct spec files with 12 passing results in the merged HTML data.

- [Merged HTML report](../reports/e2e-shard-iREC8O/html/index.html)
- [Run directory with logs and blob archives](../reports/e2e-shard-iREC8O/)

## TTA custom report rerun

On December 3, 2026, I reran the four Docker shards with the custom reporter wired into the merge. All four shards passed three tests with one worker each. The TTA report showed 12 passes, four workers in total, and the recorded test times. I verified that test details expand in Chromium and that each test links to a screenshot, video, and trace file. I then opened the custom report in Google Chrome.

```bash
TZ=Asia/Kolkata bash scripts/run-e2e-shards.sh
open -a "Google Chrome" reports/e2e-shard-ZUeaDc/tta-report/index.html
```

- [Merged TTA custom report](../reports/e2e-shard-ZUeaDc/tta-report/index.html)
- [Merged Playwright HTML report](../reports/e2e-shard-ZUeaDc/html/index.html)
