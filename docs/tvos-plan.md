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

Bygge och test på riktig hårdvara kräver en Mac med Xcode.

## Prestandatestet (`tvos/`)

Ett minimalt projekt som kör spellogiken i JavaScriptCore och ritar med rektanglar.

1. Öppna `tvos/PlayroomSiege.xcodeproj` i Xcode (16 eller senare).
2. Välj målet *PlayroomSiege* → *Signing & Capabilities* och välj ditt Team.
3. Para Apple TV:n (*Window → Devices and Simulators*; på TV:n *Inställningar →
   Fjärrkontroller och enheter → Fjärrapp och enheter*).
4. Välj din Apple TV överst i Xcode. För rättvisande siffror: *Product → Scheme →
   Edit Scheme → Run → Build Configuration: Release*. Tryck sedan ⌘R.

Utan handkontroll spelar datorn mot sig själv. En kontroll ger en spelare mot
datorn, två ger två spelare. Siffrorna längst ned uppdateras var femte sekund.
Siri Remote styr inte spelet i det här testet.

Efter ändringar i `src/core/` körs `npm run build:tvos`.
