# Plan för tvOS-versionen

tvOS har ingen webbvy, så webbskalet kan inte paketeras om. Det som återanvänds är
`src/core/`: den byggs till en enda JavaScript-fil och körs i **JavaScriptCore**,
som finns på tvOS. Regler och balans ändras då på ett ställe.

| Del | Webb | tvOS |
|---|---|---|
| Regler, dator | `src/core/` | samma kod i `JSContext` |
| Ritning | Canvas | SpriteKit |
| Styrning | Gamepad API, touch | GameController (`GCController`) |
| Ljud | WebAudio | AVFoundation |

Per bildruta skickar Swift in `Input[]`, anropar `step` och läser tillbaka
`GameState` och `events`.

Kontrollerat: logiken tar cirka 11 ms som mest på en riktig Apple TV, inom budgeten.

Att tänka på:

- Prestanda i JavaScriptCore på en riktig Apple TV (appar får ingen JIT). Om det
  inte räcker portas kärnan till Swift med testerna som facit.
- Siri Remote: Apple kräver i regel att spel hanterar den i menyerna, och den bör
  nog gå att spela med i enspelarläget.
- Två spelare kräver två `GCController` med utökad profil (fjärrkontrollen räknas inte).

Bygge och test på riktig hårdvara kräver en Mac med Xcode.

## Köra på Apple TV (`tvos/`)

1. Skapa `tvos/Local.xcconfig` med raden `DEVELOPMENT_TEAM = <ditt Team-ID>`.
   Filen ignoreras av git. Välj inte Team i Xcodes gränssnitt, för då skrivs det
   i projektfilen och krockar vid nästa `git pull`.
2. Öppna `tvos/PlayroomSiege.xcodeproj` i Xcode 16 eller senare.
3. Välj din parade Apple TV och tryck ⌘R.

Efter ändringar i `src/core/` körs `npm run build:tvos`. Efter ändringar i
`src/web/art.ts` eller `sounds.ts` körs `npm run build:art`. Nya Swift-filer läggs
in i projektet med `python3 scripts/xcodeproj.py`.

Kvar före App Store: appikon i lager, Top Shelf-bild och granskning av stödet för
Siri Remote.
