# Uruchomienie serwera

Każdy merge do `main` buduje obraz i publikuje go w GHCR. Dopóki zmienna `DEPLOY_HOST` nie jest ustawiona, samo wdrożenie jest pomijane.

Poniższe kroki wykonuje się raz.

## 1. VPS

Ubuntu 24.04, orientacyjnie 2 vCPU i 4 GB RAM. Jako root:

```bash
curl -fsSL https://get.docker.com | sh
```

```bash
useradd -m -s /bin/bash -G docker deploy && install -d -o deploy -g deploy /opt/damn /home/deploy/.ssh -m 700
```

```bash
ufw allow OpenSSH && ufw allow 80/tcp && ufw allow 443 && ufw --force enable
```

Hasło do bazy powstaje na serwerze i nigdzie indziej nie jest potrzebne:

```bash
(umask 077; printf 'DOMAIN=well-damn.pl\nPOSTGRES_PASSWORD=%s\n' "$(openssl rand -hex 24)" > /opt/damn/.env) && chown deploy: /opt/damn/.env
```

Użytkownik `deploy` należy do grupy `docker`, więc ma w praktyce uprawnienia roota. Jego klucz trzeba chronić tak samo.

## 2. Klucz do wdrożeń

Na własnym komputerze:

```bash
ssh-keygen -t ed25519 -N '' -C damn-deploy -f damn-deploy
```

Zawartość `damn-deploy.pub` dopisz na serwerze do `/home/deploy/.ssh/authorized_keys`, a potem jako root:

```bash
chown deploy: /home/deploy/.ssh/authorized_keys && chmod 600 /home/deploy/.ssh/authorized_keys
```

## 3. DNS w nazwa.pl

1. **Najpierw poczta.** Rekord `MX` wskazuje teraz na samo `well-damn.pl`. Jeśli domena ma skrzynki e-mail, ustaw `MX` na serwer pocztowy nazwa.pl, zanim zmienisz `A`.
2. Rekordy `A` dla `well-damn.pl` i `www` ustaw na adres IP serwera.

Certyfikat HTTPS Caddy pobierze sam, gdy DNS zacznie wskazywać na serwer.

## 4. Ustawienia GitHuba

Settings → Secrets and variables → Actions:

| Rodzaj | Nazwa | Wartość |
|---|---|---|
| Secret | `DEPLOY_SSH_KEY` | cała zawartość prywatnego pliku `damn-deploy` |
| Variable | `DEPLOY_KNOWN_HOSTS` | wynik `ssh-keyscan -t ed25519 ADRES_IP` |
| Variable | `DEPLOY_HOST` | adres IP serwera, ten sam co wyżej |

`DEPLOY_HOST` ustaw na końcu, bo włącza wdrożenia.

## Wycofanie wersji

Jeśli nowa wersja nie wstanie, `deploy.sh` sam przywraca poprzednią. Jeśli wstała, ale ma błąd, trzeba cofnąć zmianę przez PR albo ręcznie uruchomić starszy obraz jako `deploy`:

```bash
/opt/damn/deploy.sh ghcr.io/mautyn/damn:PELNY_SHA_COMMITA
```

Ręczne pobranie obrazu wymaga `docker login ghcr.io`, dopóki pakiet w GHCR jest prywatny. Można go ustawić jako publiczny.
