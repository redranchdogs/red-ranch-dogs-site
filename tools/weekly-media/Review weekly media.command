#!/bin/bash
# Finder starts a clean shell. Work relative to this checkout, even with spaces.
set -eu
umask 077
cd "$(dirname "$0")/../.."
if [ -x outputs/media-env/bin/python ]; then
    exec outputs/media-env/bin/python tools/weekly-media open "$@"
fi
for runner in /opt/homebrew/bin/uv /usr/local/bin/uv "$HOME/.local/bin/uv"; do
    if [ -x "$runner" ]; then
        echo "Starting with locally cached packages. If unavailable, follow the setup in tools/weekly-media/README.md." >&2
        exec "$runner" run --offline --no-python-downloads --no-project --python 3.12 \
            --with-requirements tools/weekly-media/requirements.txt python tools/weekly-media open "$@"
    fi
done
echo "First use requires Python. See the setup in tools/weekly-media/README.md."
exit 1
