# Plan prac

Każde zadanie to osobne issue z zakresem i warunkami ukończenia. Etapy są ułożone tak, żeby po każdym dało się coś uruchomić i sprawdzić. Balans jest mierzony od M3, a nie dopiero przed premierą.

## M0 Fundamenty

**Efekt:** Pusta gra działa pod well-damn.pl, a każdy merge wdraża się sam.

| Issue | Zadanie | Obszar | Zależy od |
|---|---|---|---|
| [#1](https://github.com/Mautyn/DAMN/issues/1) | Szkielet repozytorium i CI | infra | – |
| [#2](https://github.com/Mautyn/DAMN/issues/2) | Paleta, siatka i wzorcowe sprite’y | design, art | – |
| [#3](https://github.com/Mautyn/DAMN/issues/3) | Narzędzie budujące atlas z plików tekstowych | art, infra | [#1](https://github.com/Mautyn/DAMN/issues/1), [#2](https://github.com/Mautyn/DAMN/issues/2) |
| [#4](https://github.com/Mautyn/DAMN/issues/4) | Deploy na well-damn.pl | infra | [#1](https://github.com/Mautyn/DAMN/issues/1) |

## M1 Prototyp walki

**Efekt:** Kilku graczy chodzi po wspólnej mapie i walczy z potworami.

| Issue | Zadanie | Obszar | Zależy od |
|---|---|---|---|
| [#5](https://github.com/Mautyn/DAMN/issues/5) | Pętla serwera i protokół | server | [#1](https://github.com/Mautyn/DAMN/issues/1) |
| [#6](https://github.com/Mautyn/DAMN/issues/6) | Ruch, kamera i kolizje | client, server | [#5](https://github.com/Mautyn/DAMN/issues/5), [#3](https://github.com/Mautyn/DAMN/issues/3) |
| [#7](https://github.com/Mautyn/DAMN/issues/7) | Strzelanie i pociski | client, server | [#6](https://github.com/Mautyn/DAMN/issues/6) |
| [#8](https://github.com/Mautyn/DAMN/issues/8) | Zachowanie potworów | server | [#7](https://github.com/Mautyn/DAMN/issues/7) |

## M2 Konta i postacie

**Efekt:** Rejestracja, 3 sloty postaci i trwały zapis postępu.

| Issue | Zadanie | Obszar | Zależy od |
|---|---|---|---|
| [#9](https://github.com/Mautyn/DAMN/issues/9) | Baza danych i migracje | server | [#1](https://github.com/Mautyn/DAMN/issues/1) |
| [#10](https://github.com/Mautyn/DAMN/issues/10) | Rejestracja i logowanie | server, client | [#9](https://github.com/Mautyn/DAMN/issues/9) |
| [#11](https://github.com/Mautyn/DAMN/issues/11) | Trzy sloty postaci | client, server | [#10](https://github.com/Mautyn/DAMN/issues/10) |
| [#12](https://github.com/Mautyn/DAMN/issues/12) | Zapis postępu | server | [#11](https://github.com/Mautyn/DAMN/issues/11) |

## M3 Klasy, poziomy i itemy

**Efekt:** 6 klas, levelowanie, łup i pierwszy pełny test balansu.

| Issue | Zadanie | Obszar | Zależy od |
|---|---|---|---|
| [#13](https://github.com/Mautyn/DAMN/issues/13) | Statystyki, wzory walki i XP | server, balans | [#8](https://github.com/Mautyn/DAMN/issues/8), [#12](https://github.com/Mautyn/DAMN/issues/12) |
| [#14](https://github.com/Mautyn/DAMN/issues/14) | Sześć klas i ich ataki | server, client, balans | [#13](https://github.com/Mautyn/DAMN/issues/13) |
| [#15](https://github.com/Mautyn/DAMN/issues/15) | Grafiki sześciu klas | art | [#2](https://github.com/Mautyn/DAMN/issues/2), [#3](https://github.com/Mautyn/DAMN/issues/3) |
| [#16](https://github.com/Mautyn/DAMN/issues/16) | Przedmioty klasowe | server, client | [#14](https://github.com/Mautyn/DAMN/issues/14) |
| [#17](https://github.com/Mautyn/DAMN/issues/17) | Ekwipunek, itemy i łup | server, client | [#14](https://github.com/Mautyn/DAMN/issues/14) |
| [#18](https://github.com/Mautyn/DAMN/issues/18) | Symulator balansu | balans, infra | [#14](https://github.com/Mautyn/DAMN/issues/14), [#17](https://github.com/Mautyn/DAMN/issues/17) |

## M4 Miasto i Rubieże

**Efekt:** Miasto, skarbiec i otwarty świat ze strefami trudności.

| Issue | Zadanie | Obszar | Zależy od |
|---|---|---|---|
| [#19](https://github.com/Mautyn/DAMN/issues/19) | Cembrowina | art, client, server | [#12](https://github.com/Mautyn/DAMN/issues/12), [#3](https://github.com/Mautyn/DAMN/issues/3) |
| [#20](https://github.com/Mautyn/DAMN/issues/20) | Teleport i przejścia między lokacjami | server, client | [#19](https://github.com/Mautyn/DAMN/issues/19) |
| [#21](https://github.com/Mautyn/DAMN/issues/21) | Skarbiec | server, client, art | [#17](https://github.com/Mautyn/DAMN/issues/17), [#20](https://github.com/Mautyn/DAMN/issues/20) |
| [#22](https://github.com/Mautyn/DAMN/issues/22) | Generator Rubieży i strefy trudności | server | [#20](https://github.com/Mautyn/DAMN/issues/20), [#13](https://github.com/Mautyn/DAMN/issues/13) |
| [#23](https://github.com/Mautyn/DAMN/issues/23) | Grafiki stref i potworów | art | [#2](https://github.com/Mautyn/DAMN/issues/2), [#3](https://github.com/Mautyn/DAMN/issues/3) |
| [#24](https://github.com/Mautyn/DAMN/issues/24) | Drużyny | client, server | [#22](https://github.com/Mautyn/DAMN/issues/22) |

## M5 Dungeony i bossowie

**Efekt:** 3 dungeony z bossami, gwarantowanymi nagrodami i zestawami.

| Issue | Zadanie | Obszar | Zależy od |
|---|---|---|---|
| [#25](https://github.com/Mautyn/DAMN/issues/25) | Generator dungeonów i portale | server | [#22](https://github.com/Mautyn/DAMN/issues/22) |
| [#26](https://github.com/Mautyn/DAMN/issues/26) | Zatopiona Krypta: Król Utopców | server, art, balans | [#25](https://github.com/Mautyn/DAMN/issues/25), [#17](https://github.com/Mautyn/DAMN/issues/17) |
| [#27](https://github.com/Mautyn/DAMN/issues/27) | Gniazdo Strzygi: Strzyga Matka | server, art, balans | [#26](https://github.com/Mautyn/DAMN/issues/26) |
| [#28](https://github.com/Mautyn/DAMN/issues/28) | Dno Studni: Bies Cembrowy | server, art, balans | [#26](https://github.com/Mautyn/DAMN/issues/26) |
| [#29](https://github.com/Mautyn/DAMN/issues/29) | Itemy kolekcjonerskie i synergie | server, client | [#26](https://github.com/Mautyn/DAMN/issues/26) |

## M6 Śmierć i ranking

**Efekt:** Kary za śmierć, punkty i wspólna tablica.

| Issue | Zadanie | Obszar | Zależy od |
|---|---|---|---|
| [#30](https://github.com/Mautyn/DAMN/issues/30) | Śmierć i szczęście | server, client | [#19](https://github.com/Mautyn/DAMN/issues/19), [#29](https://github.com/Mautyn/DAMN/issues/29) |
| [#31](https://github.com/Mautyn/DAMN/issues/31) | Punkty i tablica rankingowa | server, client | [#17](https://github.com/Mautyn/DAMN/issues/17), [#30](https://github.com/Mautyn/DAMN/issues/30) |

## M7 UI, dźwięk i oprawa

**Efekt:** Kompletny pixelartowy interfejs, muzyka, efekty i ustawienia.

| Issue | Zadanie | Obszar | Zależy od |
|---|---|---|---|
| [#32](https://github.com/Mautyn/DAMN/issues/32) | Biblioteka UI i pixelowy font | art, client | [#2](https://github.com/Mautyn/DAMN/issues/2), [#3](https://github.com/Mautyn/DAMN/issues/3) |
| [#33](https://github.com/Mautyn/DAMN/issues/33) | HUD i wszystkie ekrany | client, art | [#32](https://github.com/Mautyn/DAMN/issues/32), [#31](https://github.com/Mautyn/DAMN/issues/31), [#16](https://github.com/Mautyn/DAMN/issues/16) |
| [#34](https://github.com/Mautyn/DAMN/issues/34) | Muzyka i efekty dźwiękowe | client | [#7](https://github.com/Mautyn/DAMN/issues/7) |
| [#35](https://github.com/Mautyn/DAMN/issues/35) | Ustawienia | client | [#32](https://github.com/Mautyn/DAMN/issues/32), [#34](https://github.com/Mautyn/DAMN/issues/34) |

## M8 Balans i premiera

**Efekt:** Gra zbalansowana, przetestowana pod obciążeniem i zabezpieczona.

| Issue | Zadanie | Obszar | Zależy od |
|---|---|---|---|
| [#36](https://github.com/Mautyn/DAMN/issues/36) | Pełny test balansu | balans | [#18](https://github.com/Mautyn/DAMN/issues/18), [#27](https://github.com/Mautyn/DAMN/issues/27), [#28](https://github.com/Mautyn/DAMN/issues/28), [#29](https://github.com/Mautyn/DAMN/issues/29), [#31](https://github.com/Mautyn/DAMN/issues/31) |
| [#37](https://github.com/Mautyn/DAMN/issues/37) | Testy obciążenia i optymalizacja | infra, server, client | [#24](https://github.com/Mautyn/DAMN/issues/24), [#28](https://github.com/Mautyn/DAMN/issues/28) |
| [#38](https://github.com/Mautyn/DAMN/issues/38) | Bezpieczeństwo, kopie i dokumenty prawne | infra, server | [#4](https://github.com/Mautyn/DAMN/issues/4), [#10](https://github.com/Mautyn/DAMN/issues/10) |
| [#39](https://github.com/Mautyn/DAMN/issues/39) | Zamknięte testy i premiera | infra | [#36](https://github.com/Mautyn/DAMN/issues/36), [#37](https://github.com/Mautyn/DAMN/issues/37), [#38](https://github.com/Mautyn/DAMN/issues/38), [#33](https://github.com/Mautyn/DAMN/issues/33), [#35](https://github.com/Mautyn/DAMN/issues/35) |

## Pokrycie wymagań

| Wymaganie | Zadania |
|---|---|
| Klasy z własnymi cechami (6) | [#14](https://github.com/Mautyn/DAMN/issues/14), [#15](https://github.com/Mautyn/DAMN/issues/15) |
| Dedykowany przedmiot klasowy z limitem czasu | [#16](https://github.com/Mautyn/DAMN/issues/16) |
| Rozwój przez poziomy | [#13](https://github.com/Mautyn/DAMN/issues/13) |
| Lepszy ekwipunek z silniejszych potworów | [#17](https://github.com/Mautyn/DAMN/issues/17) |
| Itemy podstawowe, rzadkie i kolekcjonerskie (5%) | [#17](https://github.com/Mautyn/DAMN/issues/17), [#29](https://github.com/Mautyn/DAMN/issues/29) |
| Miasto, teleport i leczenie | [#19](https://github.com/Mautyn/DAMN/issues/19), [#20](https://github.com/Mautyn/DAMN/issues/20) |
| Otwarty świat, trudniejszy z odległością | [#22](https://github.com/Mautyn/DAMN/issues/22), [#23](https://github.com/Mautyn/DAMN/issues/23) |
| Dungeony, bossowie, nagrody i powrót | [#25](https://github.com/Mautyn/DAMN/issues/25), [#26](https://github.com/Mautyn/DAMN/issues/26), [#27](https://github.com/Mautyn/DAMN/issues/27), [#28](https://github.com/Mautyn/DAMN/issues/28), [#29](https://github.com/Mautyn/DAMN/issues/29) |
| Testy balansu | [#18](https://github.com/Mautyn/DAMN/issues/18), [#36](https://github.com/Mautyn/DAMN/issues/36) |
| Wykrywanie i pościg potworów | [#8](https://github.com/Mautyn/DAMN/issues/8) |
| Spójny motyw i pixelart | [#2](https://github.com/Mautyn/DAMN/issues/2), [#3](https://github.com/Mautyn/DAMN/issues/3), [#32](https://github.com/Mautyn/DAMN/issues/32) |
| Gra w przeglądarce z zapisem postępu | [#1](https://github.com/Mautyn/DAMN/issues/1), [#12](https://github.com/Mautyn/DAMN/issues/12) |
| 3 sloty postaci | [#11](https://github.com/Mautyn/DAMN/issues/11) |
| Kara za śmierć, szansa nigdy 0% | [#30](https://github.com/Mautyn/DAMN/issues/30) |
| Ranking z premią za ekwipunek | [#31](https://github.com/Mautyn/DAMN/issues/31) |
| Wspólna gra w mieście, świecie i na bossach | [#5](https://github.com/Mautyn/DAMN/issues/5), [#19](https://github.com/Mautyn/DAMN/issues/19), [#24](https://github.com/Mautyn/DAMN/issues/24) |
| Brak PvP | [#7](https://github.com/Mautyn/DAMN/issues/7) |
| Logowanie i rejestracja | [#10](https://github.com/Mautyn/DAMN/issues/10) |
| UI, muzyka, efekty i ustawienia | [#32](https://github.com/Mautyn/DAMN/issues/32), [#33](https://github.com/Mautyn/DAMN/issues/33), [#34](https://github.com/Mautyn/DAMN/issues/34), [#35](https://github.com/Mautyn/DAMN/issues/35) |
| Skrzynia wspólna dla postaci | [#21](https://github.com/Mautyn/DAMN/issues/21) |
| Ukryte pociski innych graczy | [#7](https://github.com/Mautyn/DAMN/issues/7), [#35](https://github.com/Mautyn/DAMN/issues/35) |
| Deploy na well-damn.pl | [#4](https://github.com/Mautyn/DAMN/issues/4) |
