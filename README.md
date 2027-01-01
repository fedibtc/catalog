# Fedi Mini Apps Catalog

Catalog of webLn and Nostr sites that works well with Fedi as Fedi Mini Apps

# Contributing

To make contributions to the Fedi Mods Catalog, open a pull request adding either a section or a specific mod to the `mods` directory.

## Adding a section 

Section are groupings of mods on a specific topic, a directory under the `mods` directory. The section must have a `meta.json` structure like this:

```
{
  "title": "Your section title",
  "order": 4 #the vertical ordering of the section must increase by 1 for each section
}
```

## Adding a mod

Mods are data about the site, the mod must be in a section directory in the `mods` directory. The mod must have a `meta.json` structure like this

```
{
  "name": "Name of the mod",
  "id": "randomID", //normally lowercase one word of the site
  "url": "https://example.com", //link to site
  "iconUrl": "http://example.com/favicon.ico", // normally /favicon.ico or a square png/jpeg
  "description": "Short description of the mod.",
  "dateAdded": "2026-12-12" // the day the mod enters the catalog, YYYY-MM-DD
}
```

`dateAdded` is required: the Fedi app lists the catalog newest first by it.

## catalog.json

`/catalog.json` serves every mod as data, built at deploy time from `mods/` by `app/catalog.json/route.ts`. The Fedi app's Mini Apps tab reads it from `catalog.fedi.xyz` (Nightly reads the staging deployment), so a change to its fields is a change to the app's input: add fields freely, and keep `version: 1` fields as they are.

## Chat apps

A chat app is a small script that people in one encrypted chat use together, like a shared list. `chat-apps/<id>/` has its source: `main.ts`, its texts in `strings.json`, and `meta.json` with its name, a line about it, its `versions` and its `categoryCode`, one of those in `app/lib/categories.ts`: Fedi lists the app there as well as under "For chats". The app runs in a page without network or storage and talks to the chat through `window.webxdc`, the open format from [webxdc.org](https://webxdc.org).

```
bun run chat-apps:dev whiteboard    # three people in one chat, at localhost:3024
bun run chat-apps:test
bun run chat-apps:build whiteboard  # after every change
```

The build writes `public/chat-apps/<sha256 of the file>.js` and puts the hash first in `versions`. Commit both. A chat that uses an app stays on its version, so keep the old files. To withdraw a version, take its hash out of `versions`.

`format` in `meta.json` says what an app needs of Fedi: `script-1` finds `webxdc.fedi` with the language, names and limits, and `script-2` also `starter`, `setup` and `removed`. A Fedi app that doesn't know a format leaves the app out. For Marbles, Chess and Go, keep the last hash in `versions` last: matches from when these came with Fedi name no version, and open with it.

The icon is `public/chat-apps/<id>.png`: 192 x 192, under 20 KB, a white symbol on a plain colour that fills the square. `icon.svg` is its source.

`/chat-apps.json` serves the apps to the Fedi app, checked and built at deploy time by `app/chat-apps.json/route.ts`. As with `catalog.json`, add fields freely and keep `version: 1` fields as they are.

## Creating a PR

Fork this repo on replit or clone it locally with: 

```
git clone https://github.com/yourgithubusername/catalog
```

Enter the directory and create a branch 

```
git checkout - b mod-or-section-name
```

Create the mod or section directory with the meta.json or edit the meta.json for the mod or section you are updating 

commit your changes 
```
git add . 
git commit -m "feat: added the your-mod mod"
```

Push your changes 
```
git push 
```

Open a PR to the upstream repo

## Deploys

Every change merged to `master` is deployed to production at https://catalog.fedi.xyz.
