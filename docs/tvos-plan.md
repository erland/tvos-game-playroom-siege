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

Att kontrollera tidigt:

- Prestanda i JavaScriptCore på en riktig Apple TV (appar får ingen JIT). Om det
  inte räcker portas kärnan till Swift med testerna som facit.
- Siri Remote: Apple kräver i regel att spel hanterar den i menyerna, och den bör
  nog gå att spela med i enspelarläget.
- Två spelare kräver två `GCController` med utökad profil (fjärrkontrollen räknas inte).

Bygge och test av tvOS-appen kräver en Mac med Xcode.
