#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/.."

shard_count=4
container_user="$(id -u):$(id -g)"
mkdir -p reports
run_dir=$(mktemp -d "$PWD/reports/e2e-shard-XXXXXX")
mkdir "$run_dir/blobs"
echo "Run artifacts: $run_dir"

docker build --file docker/playwright.Dockerfile --iidfile "$run_dir/image-id" .
image=$(cat "$run_dir/image-id")

pids=()
for ((shard = 1; shard <= shard_count; shard++)); do
    shard_dir="$run_dir/shard-$shard"
    container_name="${run_dir##*/}-$shard"
    mkdir "$shard_dir"
    echo "Starting $container_name for shard $shard/$shard_count (1 worker)"
    docker run --rm --init --ipc=host --name "$container_name" --user "$container_user" \
        --mount "type=bind,source=$shard_dir,target=/results" \
        -e BASE_URL=https://app.thetestingacademy.com \
        -e PLAYWRIGHT_BLOB_OUTPUT_FILE=/results/blob/report.zip \
        "$image" test src/tests/e2e-shard --project=chromium --workers=1 \
        --retries=0 --reporter=line,blob --shard="$shard/$shard_count" \
        >"$shard_dir/run.log" 2>&1 &
    pids+=("$!")
done

status=0
missing_blob=0
for ((shard = 1; shard <= shard_count; shard++)); do
    if ! wait "${pids[shard-1]}"; then
        status=1
    fi
    echo "Shard $shard/$shard_count"
    cat "$run_dir/shard-$shard/run.log"
    blob="$run_dir/shard-$shard/blob/report.zip"
    if [[ -s "$blob" ]]; then
        cp "$blob" "$run_dir/blobs/report-$shard.zip"
    else
        echo "Shard $shard did not produce a blob report. See $run_dir/shard-$shard/run.log." >&2
        missing_blob=1
    fi
done

if (( missing_blob )); then
    exit 1
fi

docker run --rm --network none --user "$container_user" --workdir /reports \
    --mount "type=bind,source=$run_dir,target=/reports" \
    -e TZ \
    -e PLAYWRIGHT_HTML_OUTPUT_DIR=/reports/html -e PLAYWRIGHT_HTML_OPEN=never \
    "$image" merge-reports --reporter=html,/work/src/utils/CustomReporter.ts /reports/blobs

test -s "$run_dir/html/index.html"
test -s "$run_dir/tta-report/index.html"
echo "Merged HTML report: $run_dir/html/index.html"
echo "Merged TTA report: $run_dir/tta-report/index.html"
exit "$status"
