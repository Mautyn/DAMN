# Design gry: Well, Damn

Liczby w tym dokumencie to **wartości startowe**. Policzono je prostym modelem (jeden gracz, jeden potwór, stała celność), a nie w grze. Zweryfikują je symulator i testy z etapów M3 i M8.

Znak ⚑ oznacza decyzję, której nie było w wymaganiach i którą można zmienić.

## 1. Motyw ⚑

Słowiańskie dark fantasy z humorem, oparte na nazwie domeny (*well* to po angielsku także „studnia”).

Miasto **Cembrowina** stoi wokół Wielkiej Studni. Ktoś ją przeklął i ze wszystkich studni w okolicy wychodzą potwory z ludowych podań. Studnie są w tym świecie portalami, więc każde przejście między lokacjami wygląda jak studnia. Gracz, który ginie, zostaje „wyłowiony” w mieście.

## 2. Pętla gry

1. Miasto: leczenie, skrzynia, zbieranie drużyny.
2. Studnia prowadzi na **Rubieże**, czyli otwarty świat z potworami.
3. Im dalej od punktu startu, tym silniejsze potwory i lepszy łup.
4. Na Rubieżach otwierają się studnie do dungeonów.
5. Dungeon to droga do bossa, walka, nagroda i portal powrotny w to samo miejsce Rubieży.
6. Teleport do miasta i od nowa.

## 3. Sterowanie

| Akcja | Domyślnie |
|---|---|
| Ruch | WSAD |
| Celowanie i strzał | mysz, przytrzymany lewy przycisk |
| Przedmiot klasowy | spacja |
| Teleport do miasta | R |
| Interakcja (portal, skrzynia, łup) | E |
| Ekwipunek | I |

Klawisze można zmienić w ustawieniach. Wersja mobilna jest poza pierwszym wydaniem ⚑.

## 4. Klasy

| Klasa | Rola | Broń | Zasięg (kafle) | Prędkość pocisku (kafle/s) | Strzały/s | Wyróżnik |
|---|---|---|---|---|---|---|
| **Wojownik** | walka wręcz, obrażenia | miecz | 3,5 | 14 | 1,6 | najwyższe obrażenia, musi podejść blisko |
| **Studniarz** | tank | kilof | 4,5 | 12 | 1,1 | najwięcej HP i obrony, pocisk przebija cele |
| **Łucznik** | dystans | łuk | 9 | 18 | 1,6 | największy zasięg i najszybsze pociski |
| **Cień** | mobilny skrytobójca | sztylety | 5,5 | 16 | 2,2 | najszybszy ruch i najszybsze ataki |
| **Mag** | obrażenia obszarowe | kostur | 8 | 15 | 1,6 × 2 pociski | duże obrażenia, najmniej HP |
| **Zielarz** | wsparcie | różdżka | 8 | 16 | 1,5 | leczy sojuszników, słabszy atak |

### Przedmioty klasowe

Każda klasa ma własny slot na przedmiot aktywny. Działa przez określony czas, potem się odnawia. Lepszy tier wzmacnia efekt, nie skraca odnowienia. Many nie ma ⚑.

| Klasa | Przedmiot | Efekt | Czas działania | Odnowienie |
|---|---|---|---|---|
| Wojownik | Róg bojowy | +40% szybkostrzelności i +15% ruchu dla siebie, połowa premii dla pobliskich sojuszników | 4 s | 14 s |
| Studniarz | Latarnia | ściąga uwagę potworów, −30% otrzymywanych obrażeń | 4 s | 16 s |
| Łucznik | Kołczan | deszcz strzał we wskazanym miejscu, spowalnia o 40% | 3 s | 12 s |
| Cień | Płaszcz | niewidzialność dla potworów, pierwszy atak po wyjściu +75% | 3 s | 14 s |
| Mag | Księga | wybuch we wskazanym miejscu, potem płonący obszar | 3 s | 12 s |
| Zielarz | Kadzidło | leczy siebie i sojuszników w promieniu 5 kafli | 4 s | 14 s |

### Statystyki

HP, ATK (obrażenia), DEF (redukcja), SPD (ruch, kafle/s), DEX (szybkostrzelność), VIT (regeneracja).

| Klasa | HP 1→20 | ATK 1→20 | DEF 1→20 | SPD 1→20 | DEX 1→20 |
|---|---|---|---|---|---|
| Wojownik | 150→568 | 12→40 | 6→23 | 6,0→6,4 | 10→29 |
| Studniarz | 170→645 | 10→33 | 8→29 | 5,8→6,2 | 8→23 |
| Łucznik | 110→376 | 12→40 | 2→11 | 6,4→7,0 | 12→35 |
| Cień | 115→400 | 11→38 | 3→12 | 6,8→7,4 | 14→41 |
| Mag | 90→299 | 15→51 | 1→7 | 6,1→6,5 | 11→34 |
| Zielarz | 105→371 | 10→33 | 2→11 | 6,2→6,6 | 10→29 |

DEF nie obejmuje pancerza, który daje ok. 2 DEF na tier. VIT zostanie dobrany na prototypie.

### Wzory

- Obrażenia gracza: `bazowe_broni × (1 + 0,22 × tier) × (0,5 + ATK / 50)`
- Redukcja: `max(15% obrażeń, obrażenia − DEF)`, więc żaden cel nie jest odporny
- Szybkostrzelność: `bazowa × (1 + DEX / 75)`

## 5. Levelowanie

Maksymalny poziom to 20 ⚑. Dalszy rozwój to ekwipunek i ranking.

- XP do następnego poziomu: `110 × L^1,6 + 110 × L`
- XP ze zwykłego potwora: `10 + 5 × poziom`
- XP dostaje każdy, kto brał udział w walce, bez dzielenia puli, więc granie razem się opłaca ⚑
- Potwór o ponad 5 poziomów słabszy od gracza daje coraz mniej XP i punktów, minimum 10% ⚑

| Poziom | 5 | 10 | 15 | 20 |
|---|---|---|---|---|
| Łączny czas walki | ok. 14 min | ok. 55 min | ok. 2 h | ok. 3,5 h |

To czas samej walki ze zwykłymi potworami na własnym poziomie. Z podróżą, miastem i śmierciami celem jest 5–7 godzin.

## 6. Potwory

| Poziom | HP | DEF | Obrażenia pocisku | XP | Czas zabicia 1 na 1 | Trafienia do śmierci gracza |
|---|---|---|---|---|---|---|
| 1 | 70 | 1 | 12 | 15 | 1,8–2,4 s | 8 (Mag) – 43 (Studniarz) |
| 10 | 228 | 8 | 45 | 60 | 2,6–3,7 s | 5 – 19 |
| 20 | 844 | 16 | 82 | 110 | 4,8–7,2 s | 5 – 16 |

Wzory: HP `70 × 1,14^(L−1)`, obrażenia `12 + 3,7 × (L−1)`, DEF `0,8 × L`.

### Zachowanie

1. **Spoczynek:** potwór krąży przy miejscu pojawienia się.
2. **Pościg:** gracz wszedł w zasięg wykrycia, domyślnie 8 kafli.
3. **Walka:** potwór trzyma dystans właściwy dla typu i strzela swoim wzorem.
4. **Powrót:** gracz oddalił się na ponad 14 kafli albo potwór odszedł o ponad 20 kafli od swojego miejsca. Wraca i odzyskuje HP.

Zasięg porzucenia jest większy od zasięgu wykrycia, żeby potwór nie przełączał się w kółko na granicy.

**Prędkość:** domyślnie najwyżej 5,2 kafla/s, a najwolniejsza klasa ma 5,8. Test automatyczny pilnuje tej reguły. Krótka szarża z widoczną zapowiedzią jest dozwolonym wyjątkiem ⚑.

## 7. Świat

### Cembrowina (miasto)

- Bezpieczna strefa: brak potworów i strzelania. Wejście leczy do pełna.
- Gracze widzą się nawzajem. Są tu studnia na Rubieże, budynek ze skrzynią i tablica rankingu.
- Teleport do miasta działa z każdej lokacji, ładuje się 1,5 s, a gracz może w tym czasie zginąć ⚑. Bez ładowania śmierć prawie by nie występowała.

### Skarbiec

Osobna lokacja dostępna z miasta. Skrzynia ma 24 miejsca i jest wspólna dla wszystkich postaci na koncie, więc służy do przekazywania itemów między nimi.

### Rubieże (otwarty świat)

Mapa 512 × 512 kafli z punktem startu pośrodku. Poziom potworów zależy od odległości od startu:

| Strefa | Odległość | Poziom potworów | Klimat |
|---|---|---|---|
| Łąki | 0–40 | 1–4 | trawy, płoty, pierwsze utopce |
| Bór | 40–90 | 5–8 | las, wilki, leszy |
| Moczary | 90–150 | 9–13 | bagna, kikimory, błędne ognie |
| Pogorzelisko | 150–210 | 14–17 | spalone wsie, strzygi, południce |
| Czarna Ziemia | powyżej 210 | 18–20 | martwa ziemia, biesy; trudność dalej nie rośnie |

Przy samym punkcie startu jest 8 kafli bez potworów. Jedna kopia świata mieści do 60 graczy, kolejni trafiają do następnej ⚑.

### Dungeony

Układ losowany z gotowych pokoi. Elitarne potwory z Rubieży po śmierci mogą otworzyć studnię na 60 s. Wejść może każdy, kto jest w pobliżu, maksymalnie 8 osób ⚑.

| Dungeon | Strefa | Poziom | Boss | Motyw walki |
|---|---|---|---|---|
| Zatopiona Krypta | Bór | 8 | **Król Utopców** | fale, zalewanie części areny |
| Gniazdo Strzygi | Pogorzelisko | 15 | **Strzyga Matka** | szarże, przywoływanie młodych |
| Dno Studni | Czarna Ziemia | 20 | **Bies Cembrowy** | trzy fazy, gęste wzory pocisków |

Po śmierci bossa pojawiają się nagrody i portal do miejsca na Rubieżach, z którego gracz wszedł. Jeśli tamta kopia świata już nie istnieje, portal prowadzi w to samo miejsce w innej.

HP bossa rośnie z liczbą graczy: `+70%` za każdego kolejnego ⚑.

## 8. Itemy

Cztery założone sloty: broń, przedmiot klasowy, pancerz, pierścień. Plecak ma 8 miejsc.

| Rodzaj | Skąd | Cechy |
|---|---|---|
| **Podstawowe** | wszystkie potwory | tier 0–6, zależny od poziomu potwora |
| **Rzadkie** | elity (3%), bossowie (20%) | statystyki o ok. 1 tier wyżej i cecha specjalna |
| **Kolekcjonerskie** | wyłącznie dany boss, **5%** | części zestawu z bonusem synergii |

Szanse dotyczą każdego gracza osobno.

- **Gwarantowana nagroda bossa:** item podstawowy o najwyższym tierze danego dungeonu i duża porcja XP.
- **Łup jest osobisty:** każdy uczestnik ma własne losowanie i widzi tylko swoje itemy. Leczenie i ściąganie uwagi liczą się jako udział.
- **5% za zabicie bossa** to średnio 20 walk na jeden item kolekcjonerski ⚑. Szansa nie dotyczy zwykłych potworów, bo przy kilku zabiciach na minutę item przestałby być rzadki.

### Synergie

Każdy boss ma zestaw z 4 części, po jednej na slot. Bonusy działają od 2 i 4 założonych części. Części broni i przedmiotu klasowego dopasowują się do klasy postaci, która je zdobyła.

| Zestaw | 2 części | 4 części |
|---|---|---|
| Topielcza Korona (Król Utopców) | +10% HP | przedmiot klasowy zostawia falę odpychającą potwory |
| Szpony Matki (Strzyga Matka) | +8% szybkostrzelności | co 10. trafienie leczy 3% HP |
| Cembrowa Klątwa (Bies Cembrowy) | +8% obrażeń | zabicie potwora skraca odnowienie przedmiotu klasowego o 1 s |

## 9. Śmierć

Śmierć nie kasuje postaci, poziomu ani itemów. Postać wraca do miasta, tracąc:

- **10% punktów rankingowych** ⚑,
- **szczęście:** mnożnik szans na itemy rzadkie i kolekcjonerskie spada o 0,1.

Szczęście zaczyna się od 1,0 i **nigdy nie spada poniżej 0,5**, więc szansa 5% maleje najwyżej do 2,5%. Pokonanie bossa przywraca 0,05, do maksimum 1,0 ⚑. Bez odzyskiwania kilka śmierci na początku karałoby postać na zawsze.

## 10. Ranking

Punkty należą do postaci. Tablica jest wspólna dla wszystkich i pokazuje nick, klasę, poziom i punkty.

- Zwykły potwór: `poziom^1,5` punktów. Elita × 5, boss × 50.
- Premia za **założony** ekwipunek sumuje się ze wszystkich czterech slotów:

| Cecha itemu | Premia za slot |
|---|---|
| Tier | +1% za każdy tier (0–6%) |
| Rzadki | dodatkowo +5% |
| Kolekcjonerski | dodatkowo +10% |

Maksimum to +64%. „Klasę ekwipunku” z wymagań rozumiemy jako tier ⚑. Premia jest liczona w chwili zabicia potwora.

## 11. Multiplayer

- Gracze widzą się w mieście, na Rubieżach i w dungeonach.
- **Brak PvP:** serwer w ogóle nie sprawdza trafień gracza w gracza.
- **Pociski innych graczy są domyślnie ukryte.** Serwer ich nie wysyła, co oszczędza też łącze. Można je włączyć w ustawieniach.
- Pociski potworów i efekty klas wpływające na drużynę są widoczne zawsze.
- Drużyna do 8 osób: lista z HP i znaczniki na minimapie ⚑. Czat jest poza pierwszym wydaniem, bo wymaga moderacji ⚑.

## 12. Ekrany i UI

1. Logowanie i rejestracja.
2. Wybór postaci: 3 sloty, każdy zajęty (graj, usuń) albo pusty (stwórz).
3. Tworzenie postaci: 6 klas z podglądem, statystykami i opisem przedmiotu.
4. HUD: HP, XP, przedmiot klasowy z odnowieniem, ekwipunek, minimapa, drużyna, szczęście.
5. Skrzynia, przeciąganie itemów, opis itemu z porównaniem do założonego.
6. Ranking.
7. Ustawienia: głośność muzyki i efektów osobno, klawisze, pociski innych graczy, wstrząsy ekranu.
8. Ekran śmierci z informacją, co zostało utracone.

Usunięcie postaci wymaga wpisania jej nazwy. Interfejs jest po polsku ⚑.

## 13. Styl graficzny i dźwięk

- Jedna paleta 32 kolorów dla całej gry i UI.
- Kafle i postacie 16 × 16, elity 24 × 24, bossowie 48 × 48. Duże obiekty, np. studnia, mogą być większe. Skalowanie tylko całkowite, bez wygładzania.
- Ciemny obrys postaci i potworów. Światło z lewego górnego rogu.
- **Czytelność:** pociski potworów mają jasny środek i kolory zarezerwowane tylko dla nich.
- Animacje: postój 2 klatki, ruch 4, atak 2, w kierunkach dół, góra i bok (odbijany).
- Własny pixelowy font z polskimi znakami.
- Grafiki powstają w całości w tym repozytorium jako pliki tekstowe (siatka indeksów palety), z których skrypt buduje atlas PNG. Nie używamy cudzych assetów.
- Muzyka i efekty: chiptune generowany w przeglądarce, bez zewnętrznych nagrań ⚑. Osobny motyw dla miasta, Rubieży, dungeonu i bossa.
