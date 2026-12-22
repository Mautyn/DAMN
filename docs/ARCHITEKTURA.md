# Architektura

## Technologie

| Element | Wybór | Powód |
|---|---|---|
| Język | TypeScript wszędzie | wspólne wzory i typy dla klienta i serwera |
| Repozytorium | pnpm workspaces | jeden PR obejmuje klienta, serwer i dane |
| Grafika | PixiJS + Vite | szybkie rysowanie tysięcy sprite'ów przez WebGL |
| Serwer | Node.js, WebSocket (`ws`) | stałe połączenie, własna pętla gry |
| Baza | PostgreSQL | konta, postacie, itemy i ranking w transakcjach |
| Testy | Vitest, Playwright | logika oraz pełne przejścia w przeglądarce |
| Deploy | Docker Compose + Caddy na VPS | automatyczny HTTPS, prosta obsługa |

Gra wymaga stale działającego procesu i WebSocketów, więc **zwykły hosting stron (PHP, statyczny) nie wystarczy**.

## Struktura

```
apps/client      gra w przeglądarce, UI, dźwięk
apps/server      pętla gry, instancje światów, API kont
packages/shared  wzory, protokół, dane klas, potworów i itemów
packages/art     źródła pixelartów i budowanie atlasu
tools/sim        symulator balansu i boty obciążeniowe
infra            Docker Compose, Caddy, kopie zapasowe
```

Dane klas, potworów, itemów i dropów to pliki w `packages/shared`, sprawdzane schematem przy budowaniu. Zmiana balansu nie wymaga zmian w logice.

## Serwer decyduje o wszystkim

Klient wysyła tylko zamiary: kierunek, celowanie, użycie przedmiotu. Serwer liczy ruch, trafienia, łup, XP i punkty.

- Pętla: 20 kroków na sekundę. Klient rysuje w 60 kl./s.
- Własny ruch jest przewidywany lokalnie i korygowany, inni gracze są interpolowani.
- Pociski: serwer wysyła jedno zdarzenie „wystrzelono” z parametrami toru. Klient sam odtwarza lot, serwer sam rozstrzyga trafienia.
- Klient dostaje tylko obiekty z okolicy ekranu, a serwer szuka kolizji w siatce przestrzennej.
- Pociski innych graczy są pomijane, jeśli gracz nie włączył ich w ustawieniach.
- Protokół binarny z numerem wersji. Niezgodny klient dostaje prośbę o odświeżenie.

## Instancje

Miasto, skarbiec, Rubieże i dungeon to osobne instancje w jednym procesie. Przejście portalem przenosi gracza między nimi bez zrywania połączenia. Na start wystarczy jeden proces. Cel to 100 graczy naraz, sprawdzony botami w M8.

## Dane

- `accounts`: e-mail, nick, hash hasła
- `sessions`: tokeny logowania
- `characters`: konto, slot 1–3, klasa, poziom, XP, punkty, szczęście
- `items`: unikalne ID, definicja, właściciel, miejsce (założony, plecak, skrzynia)
- `item_log`: historia zdobycia i przeniesień, do wykrywania duplikatów

Każdy item ma jedno miejsce wymuszone ograniczeniem w bazie, a przeniesienia są transakcjami. Postać zapisuje się co 30 s oraz przy zmianie lokacji, śmierci, zdobyciu itemu i wyjściu. Konto może mieć jedną aktywną sesję gry.

## Bezpieczeństwo i dane osobowe

- Hasła: argon2id. Sesja w ciasteczku `HttpOnly`, `Secure`, `SameSite`.
- Limity prób logowania, rejestracji i wiadomości na połączenie.
- Serwer waliduje każdą wiadomość.
- E-mail to dana osobowa: potrzebne są polityka prywatności, regulamin i usuwanie konta.
- Potwierdzenie e-maila i reset hasła wymagają usługi wysyłki poczty.
- Repozytorium jest **publiczne**: żadnych haseł ani kluczy w kodzie, tylko w GitHub Secrets i na serwerze.

## Deploy na well-damn.pl

1. PR uruchamia lint, typy, testy i budowanie.
2. Merge do `main` buduje obraz Dockera i publikuje go w GHCR.
3. GitHub Actions wdraża obraz na VPS przez SSH i sprawdza `/health`. Niepowodzenie przywraca poprzednią wersję.
4. Przed restartem serwer zapisuje postacie i ostrzega graczy.
5. Codzienna kopia bazy trafia poza VPS. Odtworzenie jest testowane przed premierą.

Potrzebne od właściciela:

- VPS z Linuksem, orientacyjnie 2 vCPU i 4 GB RAM na start,
- rekordy DNS `A` dla `well-damn.pl` i `www`, wskazujące na VPS,
- klucz SSH do wdrożeń zapisany w GitHub Secrets,
- później: konto w usłudze wysyłki poczty.

### Stan domeny (22.12.2026)

- DNS obsługuje nazwa.pl. `well-damn.pl` i `www` wskazują na `85.128.243.47`.
- Certyfikat HTTPS na tym adresie nie obejmuje `well-damn.pl`. Po przeniesieniu na VPS Caddy wystawi własny.
- Rekord `MX` wskazuje na samo `well-damn.pl`. Zmiana rekordu `A` przekieruje więc na VPS także pocztę. Jeśli domena ma skrzynki e-mail, najpierw trzeba ustawić `MX` na serwer pocztowy nazwa.pl.
