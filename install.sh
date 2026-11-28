#!/bin/sh
# Install the repo-agent-setup CLI globally from a pinned GitHub release.
# Usage: curl -fsSL https://raw.githubusercontent.com/ABOYrbx/repo-agent-setup/main/install.sh | sh
set -eu

VERSION="${VERSION:-v0.1.0}"
REPO="ABOYrbx/repo-agent-setup"
URL="https://codeload.github.com/${REPO}/tar.gz/refs/tags/${VERSION}"

if ! command -v node >/dev/null 2>&1; then
  echo "error: Node.js 22.18+ is required" >&2
  exit 1
fi
if ! command -v npm >/dev/null 2>&1; then
  echo "error: npm is required to install the CLI" >&2
  exit 1
fi

node_major=$(node -p 'process.versions.node.split(".")[0]')
node_minor=$(node -p 'process.versions.node.split(".")[1]')
if [ "$node_major" -lt 22 ] || { [ "$node_major" -eq 22 ] && [ "$node_minor" -lt 18 ]; }; then
  echo "error: Node.js 22.18+ is required (found $(node -v))" >&2
  exit 1
fi

echo "Installing repo-agent-setup ${VERSION} from ${URL}"
npm install -g "${URL}"

repo-agent-setup --version
echo "Done. Run 'repo-agent-setup --help' to get started."
