# Playroom Siege

Barnvänligt actionspel uppifrån för Apple TV. Webbversionen används under utveckling
(iPad med touch eller handkontroll); tvOS blir den primära releasen.

## Köra

    npm install
    npm run dev      # öppna den utskrivna nätverksadressen på iPaden (samma wifi)
    npm test
    npm run build    # färdig sajt i dist/

Sammanslagning till `main` publicerar till GitHub Pages, när Pages är påslaget
under *Settings → Pages → Source: GitHub Actions*. Lägg till sidan på hemskärmen
på iPaden för helskärm.

## Styrning

| | Rörelse | Skjut | Bygg | Paus |
|---|---|---|---|---|
| Touch | styrspak, vänster halva | Skjut | Bygg | II |
| Handkontroll | vänster spak / styrkors | A / R2 | B eller X | Start |
| Tangentbord | pilar / WASD | mellanslag | B / E | Esc |

Två spelare går bara att välja när två handkontroller är anslutna. Webbläsaren
hittar en handkontroll först när man tryckt på en knapp.

## Vad som finns (prototyp 1)

En bana (Barnrummet), klossar, batterier, murar, neutrala läger, erövring av fort,
6-minutersmatcher och en datormotståndare i två nivåer.

Inte än: korktorn, fjäderfälla, turbomotor, stor kanon, spökbil, lag och
3–4 spelare, dammsugarläget och övriga banor.

Murar stoppar alla vagnar och skott, även ägarens. Bygger man in sig får man
skjuta sig ut.

Alla spelvärden finns i `src/core/config.ts`.

## Grafik

Webbens bilder är 3D-modeller i `scripts/art3d/scene.js`, renderade till
`assets/art3d/` med `npm run build:art3d`. tvOS använder tills vidare den
enklare grafiken i `src/web/art.ts` (`npm run build:art`).

## Upplägg

- `src/core/` – spelregler och datormotståndare, utan webbläsarberoenden
- `src/web/` – ritning, styrning, menyer och ljud
- [docs/tvos-plan.md](docs/tvos-plan.md) – vägen till Apple TV
