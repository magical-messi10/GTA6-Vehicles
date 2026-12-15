# VICE INDEX

VICE INDEX is an unofficial, Chinese-language vehicle guide for *Grand Theft Auto VI*. Browse cars from Leonida, compare their in-game stats and prices, and see the real-world models they resemble.

[Open VICE INDEX](https://gta6-vehicles.pages.dev/) · [Jump to the vehicle catalog](https://gta6-vehicles.pages.dev/#lookup)

## What you can do

- Search by vehicle name, manufacturer, or real-world counterpart. Filter and sort the catalog, and switch between grid and list views.
- Toggle value or performance on the result cards. Open a car for a closer look at its gallery, prices, and performance breakdown.
- Compare vehicles side by side and save favorites to My Garage. The garage is stored in your browser.
- Browse separate features on manufacturers, real-world counterparts, and customization shops. The homepage also has an interactive Cheetah and Ferrari Testarossa image comparison.

## Run locally

The site uses plain HTML, CSS, and JavaScript. It does not need a build step or an API key. From the repository root, run:

```sh
python -m http.server 8000
```

Open [localhost:8000](http://localhost:8000). Use the local server rather than opening `index.html` directly so the browser can load the JSON data.

| Path | Contents |
| --- | --- |
| `index.html` | Homepage, catalog, and page structure |
| `js/app.js`, `js/modules/` | App entry point and features, including search, catalog, comparison, and garage |
| `styles/` | Layout, typography, and motion |
| `data/` | Vehicle records, media credits, brand mappings, and references |
| `assets/` | Vehicle images, logos, fonts, and artwork |

## Sources and credits

Vehicle data draws on sources such as GTABase, IGN, and Gameta and may change as the game is updated. In-game values and real-world price estimates are shown separately. See [vehicle media credits](data/vehicle-media.json), [game brand logo sources](assets/logos/vi/SOURCES.md), and [reference data](data/references.json). Gallery images draw on material cataloged by [GTA Wiki](https://gta.wiki/).

This is a fan project and is not affiliated with Rockstar Games or Take-Two Interactive. Game artwork, logos, and other third-party material belong to their respective rights holders. Credits identify sources and do not grant permission to redistribute those assets.
