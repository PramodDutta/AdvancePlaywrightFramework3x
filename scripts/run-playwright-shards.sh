#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/.."

suite=${1:-lab}
shards=${2:-2}
if [[ $# -gt 2 || ! $shards =~ ^[1-9][0-9]*$ ]]; then
    echo "Usage: bash scripts/run-playwright-shards.sh [lab|ui|api] [shard count]" >&2
    exit 2
fi

case "$suite" in
    lab)
        network=(--network none)
        tests=(--config=labs/sharding/playwright.config.ts)
        ;;
    ui)
        network=(-e BASE_URL=https://app.thetestingacademy.com)
        tests=(--config=playwright.config.ts 'e2e_login-error-user\.spec\.ts$' 'e2e-checkout_validFixture\.spec\.ts$')
        ;;
    api)
        network=(-e BASE_URL=https://restful-booker.herokuapp.com -e BOOKER_USERNAME=admin -e BOOKER_PASSWORD=password123)
        tests=(--config=playwright.config.ts '01_basic_ping\.spec\.ts$' '05_crud\.spec\.ts$' '/02_restfulbooker_apiHelper/')
        ;;
    *)
        echo "Unknown suite '$suite'. Choose lab, ui or api." >&2
        exit 2
        ;;
esac

mkdir -p reports
run_dir=$(mktemp -d "$PWD/reports/shards-$suite-XXXXXX")
mkdir "$run_dir/blobs"
echo "Shard logs and reports will be written to $run_dir"
docker build --file docker/playwright.Dockerfile \
    --tag tta-playwright-shards:local --iidfile "$run_dir/image-id" .
image=$(cat "$run_dir/image-id")

user="$(id -u):$(id -g)"
pids=()
for ((shard = 1; shard <= shards; shard++)); do
    shard_dir="$run_dir/shard-$shard"
    mkdir "$shard_dir"
    docker run --rm --init --ipc=host --user "$user" "${network[@]}" \
        --mount "type=bind,source=$shard_dir,target=/results" \
        -e PLAYWRIGHT_BLOB_OUTPUT_FILE=/results/report.zip \
        "$image" test "${tests[@]}" --project=chromium --workers=1 \
        --retries=0 --reporter=line,blob --shard="$shard/$shards" \
        >"$shard_dir/run.log" 2>&1 &
    pids+=("$!")
done

status=0
missing_report=0
for ((shard = 1; shard <= shards; shard++)); do
    if ! wait "${pids[shard-1]}"; then
        status=1
    fi
    echo "Shard $shard/$shards"
    cat "$run_dir/shard-$shard/run.log"
    if [[ -s "$run_dir/shard-$shard/report.zip" ]]; then
        cp "$run_dir/shard-$shard/report.zip" "$run_dir/blobs/report-$shard.zip"
    else
        echo "Shard $shard produced no blob report." >&2
        missing_report=1
    fi
done

if (( missing_report )); then
    echo "Merge requires a blob report from every shard. See $run_dir for logs." >&2
    exit 1
fi

docker run --rm --network none --user "$user" \
    --mount "type=bind,source=$run_dir,target=/reports" \
    -e PLAYWRIGHT_HTML_OUTPUT_DIR=/reports/html -e PLAYWRIGHT_HTML_OPEN=never \
    "$image" merge-reports --reporter=html /reports/blobs

echo "Merged report: $run_dir/html/index.html"
exit "$status"
