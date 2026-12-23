#!/usr/bin/env bash
# Prepares a fresh Ubuntu or Oracle Linux server for deployments and prints the values that GitHub
# needs, see docs/DEPLOY.md. Usage, as root: setup.sh [DOMAIN]
# Running it again keeps the database password and replaces the deployment key.
set -euo pipefail

domain=${1:-well-damn.pl}
[ "$(id -u)" = 0 ] || { echo 'Run it as root.' >&2; exit 1; }

# With 1 GB everything fits only just, and a deployment needs more for a moment.
# Oracle Linux may come with swap of its own.
kilobytes() { awk -v name="$1:" '$1 == name { print $2 }' /proc/meminfo; }
if [ "$(kilobytes MemTotal)" -lt 2000000 ] && [ "$(kilobytes SwapTotal)" -lt 1000000 ] &&
  [ ! -e /swapfile ]; then
  fallocate -l 2G /swapfile
  chmod 600 /swapfile
  # Otherwise SELinux may stop it from being turned on after a restart.
  if command -v selinuxenabled > /dev/null && selinuxenabled; then
    chcon -t swapfile_t /swapfile
  fi
  mkswap /swapfile > /dev/null
  swapon /swapfile
  echo '/swapfile none swap sw 0 0' >> /etc/fstab
fi

# Oracle's Ubuntu has its own iptables rules, which ufw breaks. They let in only SSH, and Docker
# opens the ports of its containers by itself.
if [ ! -e /etc/iptables/rules.v4 ] && command -v ufw > /dev/null; then
  ufw allow OpenSSH
  ufw allow 80/tcp
  ufw allow 443
  ufw --force enable
fi
# Oracle Linux. Before Docker, which adds its own rules to the ones that are here when it starts.
if systemctl -q is-active firewalld 2> /dev/null; then
  firewall-cmd -q --permanent --add-port=80/tcp --add-port=443/tcp --add-port=443/udp
  firewall-cmd -q --reload
fi

command -v docker > /dev/null || curl -fsSL https://get.docker.com | sh

# The docker group is as good as root, so the key below must be protected accordingly.
id deploy &> /dev/null || useradd -m -s /bin/bash -G docker deploy
install -d -o deploy -g deploy -m 700 /opt/damn /home/deploy/.ssh

env=/opt/damn/.env
if [ -e "$env" ]; then
  sed -i "s/^DOMAIN=.*/DOMAIN=$domain/" "$env"
else
  (umask 077; printf 'DOMAIN=%s\nPOSTGRES_PASSWORD=%s\n' "$domain" "$(openssl rand -hex 24)" > "$env")
fi
chown deploy: "$env"

# The private key goes to GitHub and does not stay on the server.
tmp=$(mktemp -d)
trap 'rm -rf "$tmp"' EXIT
ssh-keygen -q -t ed25519 -N '' -C damn-deploy -f "$tmp/key"
keys=/home/deploy/.ssh/authorized_keys
touch "$keys"
sed -i '/ damn-deploy$/d' "$keys"
cat "$tmp/key.pub" >> "$keys"
chown deploy: "$keys"
chmod 600 "$keys"
# With the wrong SELinux label sshd does not read the keys.
if command -v restorecon > /dev/null; then restorecon -R /home/deploy/.ssh; fi

ip=$(curl -4fsS https://checkip.amazonaws.com)

cat <<END

The server is ready. Set these in GitHub: Settings, Secrets and variables, Actions.

Secret DEPLOY_SSH_KEY (all lines, never show it to anyone):
$(cat "$tmp/key")

Variable DEPLOY_KNOWN_HOSTS:
$ip $(cut -d' ' -f1,2 /etc/ssh/ssh_host_ed25519_key.pub)

Variable DEPLOY_DOMAIN:
$domain

Variable DEPLOY_HOST (set it last, because it turns deployments on):
$ip
END
