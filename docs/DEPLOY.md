# Deployment

The single-player demo goes to GitHub Pages and the real game to a server. They are independent.

# Demo on GitHub Pages

Every merge to `main` publishes the demo at https://mautyn.github.io/DAMN/. Until GitHub Pages is turned on, publishing is skipped. To turn it on once:

1. Settings → General → Default branch: `main`. GitHub Pages publishes only from the default branch.
2. Settings → Pages → Source: **GitHub Actions**.
3. Actions → CI → Run workflow, or merge anything.

What the demo is and what it leaves out is described in [ARCHITECTURE.md](ARCHITECTURE.md#demo-on-github-pages).

# Setting up the server

Every merge to `main` builds an image and publishes it to GHCR. Until the `DEPLOY_HOST` variable is set, the deployment itself is skipped.

The steps below are done once.

## 1. VPS

Ubuntu 24.04, roughly 2 vCPU and 4 GB RAM. As root:

```bash
curl -fsSL https://get.docker.com | sh
```

```bash
useradd -m -s /bin/bash -G docker deploy && install -d -o deploy -g deploy /opt/damn /home/deploy/.ssh -m 700
```

```bash
ufw allow OpenSSH && ufw allow 80/tcp && ufw allow 443 && ufw --force enable
```

The database password is generated on the server and is not needed anywhere else:

```bash
(umask 077; printf 'DOMAIN=well-damn.pl\nPOSTGRES_PASSWORD=%s\n' "$(openssl rand -hex 24)" > /opt/damn/.env) && chown deploy: /opt/damn/.env
```

The `deploy` user is in the `docker` group, so it effectively has root access. Protect its key accordingly.

## 2. Deployment key

On your own computer:

```bash
ssh-keygen -t ed25519 -N '' -C damn-deploy -f damn-deploy
```

Append the contents of `damn-deploy.pub` to `/home/deploy/.ssh/authorized_keys` on the server, then as root:

```bash
chown deploy: /home/deploy/.ssh/authorized_keys && chmod 600 /home/deploy/.ssh/authorized_keys
```

## 3. DNS at nazwa.pl

1. **Mail first.** The `MX` record currently points to `well-damn.pl` itself. If the domain has mailboxes, set `MX` to the nazwa.pl mail server before changing `A`.
2. Set the `A` records of `well-damn.pl` and `www` to the server's IP address.

Caddy obtains the HTTPS certificate by itself once DNS points to the server.

## 4. GitHub settings

Settings → Secrets and variables → Actions:

| Kind | Name | Value |
|---|---|---|
| Secret | `DEPLOY_SSH_KEY` | the full contents of the private file `damn-deploy` |
| Variable | `DEPLOY_KNOWN_HOSTS` | the output of `ssh-keyscan -t ed25519 IP_ADDRESS` |
| Variable | `DEPLOY_HOST` | the server's IP address, same as above |

Set `DEPLOY_HOST` last, because it turns deployments on.

## Rolling back

If a new version does not start, `deploy.sh` restores the previous one by itself. If it started but has a bug, revert the change through a PR or run an older image by hand as `deploy`:

```bash
/opt/damn/deploy.sh ghcr.io/mautyn/damn:FULL_COMMIT_SHA
```

Pulling an image by hand requires `docker login ghcr.io` as long as the GHCR package is private. It can be made public.

## Emails

Password reset and email confirmation need an SMTP server, which any mail service offers. Add its address to `/opt/damn/.env` and deploy again:

```
SMTP_URL=smtps://USER:PASSWORD@smtp.example.com:465
```

Special characters in the password must be percent-encoded. Emails come from `no-reply@` the domain, or from `MAIL_FROM` if it is set. The mail service says which DNS records (SPF, DKIM) the domain needs. Without `SMTP_URL` the game works, but a forgotten password cannot be recovered.

## Admins

Someone who already has an account becomes an admin with this command in `/opt/damn`:

```bash
IMAGE=$(cat .image) docker compose exec db psql -U damn -d damn -c "UPDATE accounts SET role = 'admin' WHERE lower(nickname) = lower('NICKNAME')"
```

It must say `UPDATE 1`. Use `'player'` to take the role away.
