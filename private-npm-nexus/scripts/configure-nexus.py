"""Configure the dedicated loopback Nexus service started by compose.yaml."""
import base64
import json
import os
from pathlib import Path
import secrets
import subprocess
import sys
from urllib.error import HTTPError
from urllib.request import Request, urlopen

ROOT = Path(__file__).resolve().parent.parent
ORIGIN = "http://127.0.0.1:4873"
REPO = "tta-npm"
AUTH_KEY = f"//127.0.0.1:4873/repository/{REPO}/:_auth="


def basic_auth(username, password):
    return base64.b64encode(f"{username}:{password}".encode()).decode()


def configure():
    password = os.environ.get("NEXUS_ADMIN_PASSWORD")
    if not password:
        password = subprocess.check_output(
            ["docker", "compose", "exec", "-T", "nexus", "cat", "/nexus-data/admin.password"],
            cwd=ROOT, text=True,
        ).strip()
    admin = basic_auth("admin", password)

    def request(path, method="GET", body=None, auth=admin):
        req = Request(f"{ORIGIN}/service/rest/v1/{path}", method=method,
                      headers={"Authorization": f"Basic {auth}", "Content-Type": "application/json"},
                      data=json.dumps(body).encode() if body is not None else None)
        with urlopen(req, timeout=30) as response:
            data = response.read()
            return json.loads(data) if data else None

    if not request("system/eula")["accepted"] or not request(
            "system/mandatory-telemetry-acknowledgement")["acknowledgement"]:
        sys.exit(f"Complete Community Edition onboarding at {ORIGIN} and run this command again.")

    anonymous = request("security/anonymous")
    if anonymous["enabled"]:
        anonymous["enabled"] = False
        request("security/anonymous", "PUT", anonymous)

    existing = {repo["name"]: repo for repo in request("repositories")}
    if REPO not in existing:
        request("repositories/npm/hosted", "POST", {
            "name": REPO, "online": True,
            "storage": {"blobStoreName": "default", "strictContentTypeValidation": True,
                        "writePolicy": "ALLOW_ONCE"},
        })
    config = request(f"repositories/npm/hosted/{REPO}")
    if not config["online"] or config["storage"]["writePolicy"] != "ALLOW_ONCE":
        sys.exit(f"Expected an online npm hosted repository with redeployment disabled: {REPO}")

    auth_dir = ROOT / ".local"
    auth_dir.mkdir(mode=0o700, exist_ok=True)
    roles = {role["id"] for role in request("security/roles")}
    for kind, actions in {"reader": ["browse", "read"],
                          "publisher": ["browse", "read", "add", "edit"]}.items():
        identity = f"tta-npm-{kind}"
        if identity not in roles:
            request("security/roles", "POST", {
                "id": identity, "name": identity, "description": f"TTA npm {kind}",
                "roles": [], "privileges": [f"nx-repository-view-npm-{REPO}-{a}" for a in actions],
            })
        config_file = auth_dir / f"{kind}.npmrc"
        users = request(f"security/users?userId={identity}")
        exists = any(user["userId"] == identity for user in users)
        if not config_file.exists():
            if exists:
                sys.exit(f"Restore {config_file} or reset {identity}'s credentials in Nexus.")
            token = basic_auth(identity, secrets.token_urlsafe(36))
            with os.fdopen(os.open(config_file, os.O_CREAT | os.O_EXCL | os.O_WRONLY, 0o600), "w") as out:
                out.write(AUTH_KEY + token + "\n")
        line = config_file.read_text().strip()
        if not line.startswith(AUTH_KEY):
            sys.exit(f"Unexpected registry in {config_file}")
        username, user_password = base64.b64decode(line[len(AUTH_KEY):]).decode().split(":", 1)
        if username != identity:
            sys.exit(f"Expected credentials for {identity} in {config_file}")
        if not exists:
            request("security/users", "POST", {
                "userId": identity, "firstName": "TTA", "lastName": kind, "emailAddress": f"{kind}@example.invalid",
                "password": user_password, "status": "active", "roles": [identity],
            })
    print(f"Nexus is configured. Use .local/publisher.npmrc to publish and .local/reader.npmrc to install.")


if __name__ == "__main__":
    try:
        configure()
    except HTTPError as error:
        sys.exit(f"Nexus returned HTTP {error.code} for {error.url}")
