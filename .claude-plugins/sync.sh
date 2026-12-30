#!/usr/bin/env bash
#
# Refresh the plugins here from the checkout they are developed in, given in
# CLAUDE_PLUGINS_REPO. This repo is public: read the diff before you commit it.
#
#   .claude-plugins/sync.sh           every plugin already in plugins/
#   .claude-plugins/sync.sh <name>    one plugin (a new one also needs an entry
#                                     in .claude-plugin/marketplace.json)
set -euo pipefail

here="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
source_repo="${CLAUDE_PLUGINS_REPO:?set it to the checkout the plugins are developed in}"

names=("$@")
if ((${#names[@]} == 0)); then
    for dir in "$here"/plugins/*/; do names+=("$(basename "$dir")"); done
fi

for name in "${names[@]}"; do
    # Files git tracks, as they are on disk; ignored and generated ones stay behind
    if [[ -z "$(git -C "$source_repo" ls-files -- "plugins/$name/")" ]]; then
        echo "sync: no plugin \"$name\" in $source_repo" >&2
        exit 1
    fi
    new="$(mktemp -d)"
    git -C "$source_repo" ls-files -z -- "plugins/$name/" |
        tar -C "$source_repo" --null -T - -cf - | tar -C "$new" -xf -
    rm -rf "${here:?}/plugins/$name"
    mv "$new/plugins/$name" "$here/plugins/$name"
    rmdir "$new/plugins" "$new"
    echo "synced $name $(sed -n 's/.*"version": "\(.*\)".*/\1/p' "$here/plugins/$name/.claude-plugin/plugin.json")"
done

git -C "$here" status --short -- .
