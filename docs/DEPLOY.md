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

## 1. Machine

Ubuntu 24.04 or Oracle Linux 9 with roughly 2 vCPU and 4 GB RAM, x86 or ARM. TCP 80, TCP 443 and UDP 443 must be open to the internet.

### Oracle Cloud Always Free

As of 2026-12-23, [the free limit](https://docs.oracle.com/en-us/iaas/Content/FreeTier/freetier_topic-Always_Free_Resources.htm) is 2 ARM cores, 12 GB RAM and 200 GB of disk, in the home region of the account.

1. Compute → Instances → Create instance.
   - Image: Canonical Ubuntu 24.04 or Oracle Linux 9.
   - Shape: Ampere, `VM.Standard.A1.Flex`, 2 OCPU and 4 GB.
   - Networking: a new virtual cloud network with a public subnet and a public IPv4 address.
   - SSH keys: generate a pair and save the private key.
2. In the subnet's security list add ingress rules from `0.0.0.0/0` for TCP 80, TCP 443 and UDP 443.

"Out of host capacity" means that the region has no free machines at the moment: try another availability domain or try later. Until then the other free shape, `VM.Standard.E2.1.Micro` (x86, 1 GB RAM), can do for about 30 players:

- It is guaranteed only 1/8 of an OCPU. With a quarter of one processor thread for the server and PostgreSQL together, 95% of the ticks took at most 41 ms with 30 players, 60 ms with 60 and 109 ms with 100, and they have to fit in 50 ms. This was a simulation, not the real machine, and without Caddy.
- The setup script adds 2 GB of swap to it, unless the system came with some.
- Oracle counts it as idle without looking at its memory, so it is easier to lose.

Oracle may reclaim a free machine if over 7 days its processor, network and memory all stay below 20%. The machine has 4 GB rather than 12 so that the game uses a larger part of its memory, but that is no guarantee.

## 2. Setup script

Log in with `ssh -i KEY_FILE USER@IP_ADDRESS` and run the command below. The user is `ubuntu` on Oracle's Ubuntu, `opc` on Oracle Linux and usually `root` with other providers.

```bash
curl -fsSL https://raw.githubusercontent.com/Mautyn/DAMN/main/infra/setup.sh | sudo bash -s -- well-damn.pl
```

`infra/setup.sh` installs Docker, creates the `deploy` user and a random database password, and prints the values for step 4. Running it again replaces the deployment key, but not the password.

The `deploy` user is in the `docker` group, so it effectively has root access. Protect its key accordingly.

## 3. DNS at nazwa.pl

1. **Mail first.** The `MX` record currently points to `well-damn.pl` itself. If the domain has mailboxes, set `MX` to the nazwa.pl mail server before changing `A`.
2. Set the `A` records of `well-damn.pl` and `www` to the server's IP address.

Caddy obtains the HTTPS certificate by itself once DNS points to the server.

## 4. GitHub settings

Settings → Secrets and variables → Actions. The script printed all the values:

| Kind | Name | Value |
|---|---|---|
| Secret | `DEPLOY_SSH_KEY` | the private deployment key, all lines |
| Variable | `DEPLOY_KNOWN_HOSTS` | the server's address and its public key |
| Variable | `DEPLOY_DOMAIN` | the domain, `well-damn.pl` if not set |
| Variable | `DEPLOY_HOST` | the server's IP address |

Set `DEPLOY_HOST` last, because it turns deployments on. Then Actions → CI → Run workflow on `main`, or merge anything.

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

It must say `UPDATE 1`. Use `'player'` to take the role away. Both work after the page is refreshed. An admin has a panel for testing in the game, opened with F2, and moves proposals at `/plan`.
