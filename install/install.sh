#!/usr/bin/env bash
# Shipment AI CLI - Transparent macOS & Linux Installer
# Plain-text, auditable, user-scope only (NO sudo, NO telemetry, NO hidden files).
# Usage:
#   curl -fsSL "https://shipment-ai.glassbox-lab-ai.workers.dev/install/install.sh" | bash

set -euo pipefail

DEFAULT_SERVER="${SHIPMENT_SERVER_URL:-https://shipment-ai.glassbox-lab-ai.workers.dev}"
DEFAULT_SERVER="${DEFAULT_SERVER%/}"
INSTALL_DIR="${HOME}/.shipment-ai"
VENV_DIR="${INSTALL_DIR}/venv"
BIN_DIR="${HOME}/.local/bin"
APP_DIR="${INSTALL_DIR}/app"
REPO_URL="${SHIPMENT_REPO_URL:-}"
NO_PATH_EDIT="${SHIPMENT_NO_PATH_EDIT:-0}"

echo ""
echo "Shipment AI CLI Installer (macOS / Linux, user-scope only)"
echo "Install folder: ${INSTALL_DIR}"
echo "Default server: ${DEFAULT_SERVER}"

find_python() {
  local cand
  for cand in python3 python /opt/homebrew/bin/python3 /usr/local/bin/python3; do
    if command -v "${cand}" >/dev/null 2>&1; then
      if "${cand}" -c 'import sys; raise SystemExit(0 if sys.version_info >= (3, 9) else 1)' >/dev/null 2>&1; then
        command -v "${cand}"
        return 0
      fi
    fi
  done
  return 1
}

if ! PY="$(find_python)"; then
  echo "ERROR: Python 3.9 or newer is required." >&2
  echo "Install Python 3 (e.g. Homebrew 'brew install python' or your OS package manager) and re-run." >&2
  exit 1
fi
PY_VER="$("${PY}" -c 'import sys; print(f"{sys.version_info[0]}.{sys.version_info[1]}")')"
echo "Using Python ${PY_VER} (${PY})"

mkdir -p "${INSTALL_DIR}" "${BIN_DIR}" "${APP_DIR}"

NEEDS_VENV=0
if [[ ! -x "${VENV_DIR}/bin/python" ]]; then
  NEEDS_VENV=1
elif ! "${VENV_DIR}/bin/python" -m pip --version >/dev/null 2>&1; then
  echo "Existing virtual environment looks incomplete; recreating..."
  rm -rf "${VENV_DIR}"
  NEEDS_VENV=1
fi

if [[ "${NEEDS_VENV}" -eq 1 ]]; then
  echo "Creating isolated Python virtual environment..."
  if ! "${PY}" -m venv "${VENV_DIR}"; then
    echo "ERROR: Failed to create Python virtual environment." >&2
    echo "On Debian/Ubuntu, install it with: sudo apt install python3-venv" >&2
    exit 1
  fi
fi

IS_LOCAL_SHIPMENT_REPO=0
if [[ -f "./pyproject.toml" ]] && grep -qE 'name[[:space:]]*=[[:space:]]*"shipment-ai-cli"' ./pyproject.toml; then
  IS_LOCAL_SHIPMENT_REPO=1
fi

if [[ -n "${REPO_URL}" ]]; then
  echo "Installing shipment-ai-cli from ${REPO_URL} ..."
  "${VENV_DIR}/bin/python" -m pip install --disable-pip-version-check --upgrade "git+${REPO_URL}"
  LAUNCH_CMD="exec \"${VENV_DIR}/bin/python\" -m shipment_cli.cli \"\$@\""
elif [[ "${IS_LOCAL_SHIPMENT_REPO}" -eq 1 ]]; then
  echo "Installing shipment-ai-cli from current local repository..."
  "${VENV_DIR}/bin/python" -m pip install --disable-pip-version-check --upgrade .
  LAUNCH_CMD="exec \"${VENV_DIR}/bin/python\" -m shipment_cli.cli \"\$@\""
else
  echo "Installing httpx dependency..."
  "${VENV_DIR}/bin/python" -m pip install --disable-pip-version-check --quiet --upgrade "httpx>=0.27.0"
  CLI_FILE="${APP_DIR}/shipment_cli.py"
  CLI_URL="${DEFAULT_SERVER}/install/shipment_cli.py"
  TMP_FILE="$(mktemp "${APP_DIR}/shipment_cli.py.XXXXXX")"
  trap 'rm -f "${TMP_FILE}"' EXIT
  echo "Downloading auditable CLI script from ${CLI_URL} ..."
  curl -fsSL --connect-timeout 15 --max-time 30 "${CLI_URL}" -o "${TMP_FILE}"
  if [[ ! -s "${TMP_FILE}" ]] || [[ "$(wc -c < "${TMP_FILE}")" -lt 1000 ]]; then
    echo "ERROR: Downloaded CLI script was unexpectedly empty or incomplete." >&2
    exit 1
  fi
  mv -f "${TMP_FILE}" "${CLI_FILE}"
  trap - EXIT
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

VER_OUT="$("${BIN_DIR}/shipment" --version)"
echo "Verified: ${VER_OUT}"

if [[ ":${PATH}:" != *":${BIN_DIR}:"* ]]; then
  PATH_LINE='export PATH="$HOME/.local/bin:$PATH"'
  ADDED_RC=""
  if [[ "${NO_PATH_EDIT}" != "1" ]]; then
    SHELL_NAME="$(basename "${SHELL:-}")"
    if [[ "${SHELL_NAME}" == "zsh" ]]; then
      RC_FILE="${HOME}/.zshrc"
    elif [[ "${SHELL_NAME}" == "bash" ]]; then
      if [[ -f "${HOME}/.bashrc" ]]; then
        RC_FILE="${HOME}/.bashrc"
      else
        RC_FILE="${HOME}/.bash_profile"
      fi
    else
      RC_FILE="${HOME}/.profile"
    fi
    if [[ -f "${RC_FILE}" ]]; then
      if ! grep -Fq '.local/bin' "${RC_FILE}"; then
        printf '\n# Added by Shipment AI CLI installer\n%s\n' "${PATH_LINE}" >> "${RC_FILE}"
        ADDED_RC="${RC_FILE}"
      fi
    else
      printf '# Added by Shipment AI CLI installer\n%s\n' "${PATH_LINE}" > "${RC_FILE}"
      ADDED_RC="${RC_FILE}"
    fi
  fi
  if [[ -n "${ADDED_RC}" ]]; then
    echo "Added ~/.local/bin to PATH in ${ADDED_RC}. Open a new terminal or run:"
    echo "  source \"${ADDED_RC}\""
  else
    echo "Note: add ${BIN_DIR} to your PATH, e.g.:"
    echo "  ${PATH_LINE}"
  fi
fi

echo ""
echo "Done! Run 'shipment' (or 'shipment --solve \"molar mass Ca(OH)2\"')."
echo "Uninstall anytime: rm -rf \"${INSTALL_DIR}\" \"${BIN_DIR}/shipment\""
echo ""
