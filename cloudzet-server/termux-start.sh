#!/data/data/com.termux/files/usr/bin/bash
set -euo pipefail
cd "$(dirname "$0")"
umask 077
if command -v termux-setup-storage >/dev/null 2>&1; then termux-setup-storage || true; fi
if ! command -v node >/dev/null 2>&1; then
  echo "Node.js is missing. Install it with: pkg install nodejs-lts"
  exit 1
fi
major="$(node -p "Number(process.versions.node.split('.')[0])")"
if [ "$major" -lt 22 ] || { [ "$major" -eq 22 ] && [ "$(node -p "Number(process.versions.node.split('.')[1])")" -lt 13 ]; }; then
  echo "Cloudzet needs Node.js 22.13+. Current: $(node --version)"
  echo "Run: pkg upgrade -y && pkg install nodejs-lts -y"
  exit 1
fi
if [ ! -f .env ]; then
  echo "First-time private Cloudzet setup."
  read -r -p "Owner email: " owner_email
  read -r -s -p "Create owner password (minimum 12 characters): " owner_password
  echo
  if [ "${#owner_password}" -lt 12 ]; then echo "Password must be at least 12 characters."; exit 1; fi
  password_hash="$(CLOUDZET_PASSWORD="$owner_password" node create-password-hash.mjs)"
  unset owner_password
  read -r -p "Exact HTTPS Vercel dashboard origin [https://plumtv-cloudzet-golidendabezinhle-2280.vercel.app]: " dashboard_origin
  dashboard_origin="${dashboard_origin:-https://plumtv-cloudzet-golidendabezinhle-2280.vercel.app}"
  case "$dashboard_origin" in https://*) ;; *) echo "Dashboard origin must start with https://"; exit 1;; esac
  data_dir="$HOME/.local/share/cloudzet/data"
  if [ -d "$HOME/storage/external-1" ] && [ -w "$HOME/storage/external-1" ]; then
    data_dir="$HOME/storage/external-1/PLUMTV-Cloudzet/data"
    echo "Writable removable SD card detected; using it for the database."
  else
    echo "No writable removable SD-card mount detected. Using Termux private storage for now."
    echo "We can move the database to SD after Android grants access."
  fi
  mkdir -p "$data_dir"
  session_secret="$(node -e "process.stdout.write(require('node:crypto').randomBytes(48).toString('hex'))")"
  cat > .env <<ENV
OWNER_EMAIL=$owner_email
OWNER_PASSWORD_HASH=$password_hash
SESSION_SECRET=$session_secret
DASHBOARD_ORIGIN=$dashboard_origin
DATABASE_PATH=$data_dir/cloudzet.sqlite
ENV
  chmod 600 .env
  unset password_hash session_secret
fi
echo "Installing Cloudzet dependencies..."
npm install
echo "Starting Cloudzet API. Keep Termux open while the service is needed."
npm start
