#!/bin/sh
# Install the repo-agent-setup CLI globally from a pinned GitHub release.
# Usage: curl -fsSL https://github.com/ABOYrbx/repo-agent-setup/releases/latest/download/install.sh | sh
set -eu

REPO="ABOYrbx/repo-agent-setup"
API="https://api.github.com/repos/${REPO}/releases/latest"

if [ -n "${VERSION:-}" ]; then
  TAG="$VERSION"
else
  TAG=$(curl -fsSL "$API" | sed -n 's/.*"tag_name": *"\([^"]*\)".*/\1/p' | head -1)
  if [ -z "$TAG" ]; then
    echo "error: could not determine the latest release; set VERSION explicitly" >&2
    exit 1
  fi
fi
URL="https://codeload.github.com/${REPO}/tar.gz/refs/tags/${TAG}"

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
