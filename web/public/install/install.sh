#!/usr/bin/env bash
# Shipment AI CLI — Transparent macOS & Linux Installer
# Plain-text, auditable, user-scope only (NO sudo, NO telemetry, NO hidden files).
# Usage:
#   curl -fsSL "https://shipment-ai.glassbox-lab-ai.workers.dev/install/install.sh" | bash

set -euo pipefail

DEFAULT_SERVER="${SHIPMENT_SERVER_URL:-https://shipment-ai.glassbox-lab-ai.workers.dev}"
INSTALL_DIR="${HOME}/.shipment-ai"
VENV_DIR="${INSTALL_DIR}/venv"
BIN_DIR="${HOME}/.local/bin"
APP_DIR="${INSTALL_DIR}/app"
REPO_URL="${SHIPMENT_REPO_URL:-}"

echo ""
echo "Shipment AI CLI Installer (macOS / Linux, user-scope only)"
echo "Install folder: ${INSTALL_DIR}"
echo "Default server: ${DEFAULT_SERVER}"

if command -v python3 >/dev/null 2>&1; then
  PY="python3"
else
  echo "ERROR: Python 3.9+ is required. Install python3 and re-run." >&2
  exit 1
fi

mkdir -p "${INSTALL_DIR}" "${BIN_DIR}" "${APP_DIR}"

if [[ ! -x "${VENV_DIR}/bin/python" ]]; then
  echo "Creating isolated Python virtual environment..."
  "${PY}" -m venv "${VENV_DIR}"
fi

if [[ -n "${REPO_URL}" ]]; then
  echo "Installing shipment-ai-cli from ${REPO_URL} ..."
  "${VENV_DIR}/bin/pip" install --upgrade "git+${REPO_URL}"
  LAUNCH_CMD="exec \"${VENV_DIR}/bin/python\" -m shipment_cli.cli \"\$@\""
elif [[ -f "./pyproject.toml" ]]; then
  echo "Installing shipment-ai-cli from current local folder..."
  "${VENV_DIR}/bin/pip" install --upgrade .
  LAUNCH_CMD="exec \"${VENV_DIR}/bin/python\" -m shipment_cli.cli \"\$@\""
else
  echo "Installing httpx dependency..."
  "${VENV_DIR}/bin/pip" install --quiet --upgrade "httpx>=0.27.0"
  CLI_FILE="${APP_DIR}/shipment_cli.py"
  CLI_URL="${DEFAULT_SERVER}/install/shipment_cli.py"
  echo "Downloading auditable CLI script from ${CLI_URL} ..."
  curl -fsSL "${CLI_URL}" -o "${CLI_FILE}"
  if command -v sha256sum >/dev/null 2>&1; then
    echo "SHA-256: $(sha256sum "${CLI_FILE}" | awk '{print $1}')"
  elif command -v shasum >/dev/null 2>&1; then
    echo "SHA-256: $(shasum -a 256 "${CLI_FILE}" | awk '{print $1}')"
  fi
  LAUNCH_CMD="exec \"${VENV_DIR}/bin/python\" \"${CLI_FILE}\" \"\$@\""
fi

cat > "${BIN_DIR}/shipment" <<EOF
#!/usr/bin/env bash
export SHIPMENT_SERVER_URL="\${SHIPMENT_SERVER_URL:-${DEFAULT_SERVER}}"
${LAUNCH_CMD}
EOF
chmod +x "${BIN_DIR}/shipment"

echo ""
echo "Done! Run 'shipment' (or 'shipment --solve \"molar mass Ca(OH)2\"')."
if [[ ":${PATH}:" != *":${BIN_DIR}:"* ]]; then
  echo "Note: add ${BIN_DIR} to your PATH, e.g.:"
  echo "  export PATH=\"\$HOME/.local/bin:\$PATH\""
fi
echo "Uninstall anytime: rm -rf \"${INSTALL_DIR}\" \"${BIN_DIR}/shipment\""
echo ""
