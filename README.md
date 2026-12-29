# PHYCE

A first-person and third-person city you can walk and drive, with a hallucination engine that reshapes it live. 66 effects, every one adjustable, all of them stackable.

> **Photosensitivity warning.** The game shows moving patterns, shifting color and pulsing light. Press **N** at any time to return to normal vision.

## Play

Unzip `PHYCE-1.6.0-win-x64.zip` and run `PHYCE.exe`, or run `PHYCE-Setup-1.6.0.exe` to install it. Windows 10 or 11, 64-bit, with a dedicated graphics card recommended. The game isn't code-signed, so Windows SmartScreen may ask you to confirm: choose **More info**, then **Run anyway**.

| Key | Does |
| --- | --- |
| W A S D, mouse | Walk or drive, look |
| Shift, Space, Ctrl | Sprint, jump (handbrake in a car), walk slowly |
| F | Get in or out of any car, talk to wizards, pick things up, ride the tower lift |
| V, C | Switch camera, look behind |
| Tab | Hallucination editor |
| 1 to 9, mouse wheel | Item slots (the same number again puts the item away) |
| I, J | Inventory, drop what you hold |
| `,` `.` | Previous and next preset |
| `[` `]`, Alt + wheel | Weaker or stronger |
| N, X, T | Normal vision, randomize, quick effect bar (then 1 to 8) |
| B | Garage: nine vehicles, any color |
| G, E, Q | Manual gearbox on or off, shift up, shift down |
| L, H, R | Headlights, horn (siren in a police car), flip the car upright |
| `~` | Dev menu |
| Left click | Punch, shoot, throw, smoke or take what you're holding |
| Right click, R | Aim, reload (or flip your car if your hands are empty) |
| M, U, Esc | Music, hide the interface, pause |

Every key can be changed under Controls.

## Story

Eighteen chapters, from the main menu. You have five dollars, a man in the park has one tab of LSD, and your couch is across the street behind the red door. After the second chapter his bag is open: everything in it costs $5, and the gangs have full pockets.

- The gold marker shows where to go. In a conversation, press a number to answer and `Esc` to skip a line.
- The story saves itself at every step. Dying puts you back at the start of the step you were on.
- Finished chapters can be replayed from the **Story** page. There are two endings, and the city stays open afterwards.
- The dev menu, the garage and the hallucination editor are locked in the story. Press their key and a keypad comes up; the code is **7002**, and it stays unlocked until you leave the story.
- Bosses show a health bar at the top. Each one has a trick to it, and the goal line tells you what it is.
- Story saves from version 1.5 carry over: the new chapters sit just before the last one.
- **N** still returns to normal vision at any moment and never blocks the story.

`node test/story.mjs` plays the whole thing twice, once to each ending.

## Trippy Walks

A forest with no end. Follow the path or leave it; there is nothing to finish. The woods change every couple of hundred metres, eight kinds in all, and the hallucination never holds still. Press F to let your legs do the walking, `[` and `]` for weaker or stronger, Tab for the hallucination editor, N for normal vision. Your pockets have a few things in them.

The forest is in `src/story/forest.js`: add a wood to `WOODLANDS`, or an effect to `VOICES`.

## Home

The red door with the two plant pots, on the east side of the park, is yours in the sandbox too. Press F on the couch to sit. Smoke stays in the room and builds up; enough of it gets you high by itself. The higher you are, the more company you have.

The room is built in `src/story/places.js`. Its three posters are canvases, ready to be swapped for pictures.

## Sandbox

You start with bare hands. Five wizards stand somewhere in the city; find one, press F, and they hand you free things to smoke or take. In the inventory (I) you drag items between the bag and the nine slots, or out of the window to drop them.

Cars have drivers, and sometimes passengers. Shoot the driver and the car rolls to a stop. Stop next to one and press F to take it.

Press `~` for the dev menu:

- **Items** gives you any of 42 things. Guns: pistol, revolver, stun gun, SMG, shotgun, sawn-off, assault rifle, battle rifle, machine gun, minigun, sniper rifle, grenade launcher, rocket launcher. Also a bat, a knife, a machete, grenades and molotovs, everything there is to smoke, sniff or swallow, and naloxone, which reverses an opioid overdose. Opioids add up: take too many and you stop breathing.
- **Player** has invincibility, flying, super punch, speed, jump, gravity, slow motion and teleports.
- **Police and gangs** switches each on or off, sets your wanted level, and starts fights.
- **People** sets the chance that someone you punch fights back (10% to start), head size, crowds and riots.
- **Cars** spawns, repairs, launches and blows up cars, and changes power and grip.
- **Crashes** adjusts how cars bend: softness, strength, springiness, dent size, fragility, and what is allowed to break. Presets run from Realistic to Tank and Jelly.
- **Blood and gore** sets how much blood, how far it sprays, its color, how long it stays, and whether arms, legs and heads come off. Presets run from None to Ridiculous, and Paint replaces it with color. The same page is in Settings.
- **Substances** sets how strong and how long each one is. Normal vision (N) ends all of them at once.
- **Visuals** has night vision, thermal, VHS, comic, pixel and noir filters, plus wireframe.

Crash, gore and substance settings are saved. Cheats switch off when you close the game.

## Gangs and police

Four gangs hold their own corners: Moss Street, Nine Lanterns, Harbor Kings and The Violets. Their turf is colored on the map. They leave you alone until you hurt one of them or hold a gun on them; then the whole crew comes. Start with fists and they fight with fists, bats and knives; bring a gun, or keep it going, and theirs come out too. Beat a crew and you can take what they dropped.

The police work on five stars, shown at the top right. Crimes count when an officer sees them or a passer-by gets a call through.

| Stars | What comes |
| --- | --- |
| 1 | One car. Officers try to arrest you, and shoot only if you're armed |
| 2 | More cars, and they shoot |
| 3 | Shotguns, ramming and roadblocks |
| 4 | Response vans with armored officers, and a helicopter with a searchlight |
| 5 | Everything, with rifles |

Get out of sight and the stars blink while they search the blue circle on the map. Stay hidden and they give up. The **Police and gangs** page of the dev menu turns either one off, sets your stars, and brings a crew to you.

If you run out of health the screen goes black at once, then fades back in as you wake up. `Esc` pauses and shows a map of the whole city.

## Graphics

Settings opens beside the live city, so you see each change as you make it. The presets are Potato, Low, Medium, High, Ultra, Cinematic and Custom; change anything and it's kept as Custom, ready to come back to.

- **Light:** sun shadows, soft edges, golden hour, moving sun, ambient occlusion, reflections, light through skin and leaves
- **Air and sky:** realistic scattering sky, volumetric clouds, volumetric fog, sun shafts
- **Camera:** bloom, motion blur, depth of field, ACES tone mapping, color grading with five looks, dynamic exposure, vignette, chromatic aberration, film grain
- **Quality:** effects, edge smoothing (FXAA, 2× to 8× MSAA, or both), textures, particles, smoke, render resolution, view distance, detail distance, crowd size
- **Comfort:** field of view, camera motion, look smoothing, flash limiting

`node test/effects.mjs` renders the city with each switch on and off and fails if the picture doesn't change.

Worth finding: the four-level car park, the gallery with its mezzanine, the bandstand, and the observation deck (look for the gold lift doors on the tallest tower).

## Build

Needs [Node.js](https://nodejs.org) 22 or newer.

```
npm install
npm start          # run the desktop game
npm run dev        # run in a browser with live reload
npm test           # unit tests, then a click-through of the real game (needs Chrome; set CHROME to its path)
npm run dist       # build the Windows zip and installer into release/
```

GitHub also builds both files on every push: open the **Actions** tab, pick the latest run and download **PHYCE-windows**. Pushing a tag such as `v1.0.1` publishes a release.

## How it fits together

| Folder | Holds |
| --- | --- |
| `src/trip` | The hallucination engine: effect registry, shader builder, presets, palettes |
| `src/core` | Render pipeline, materials, generated textures, settings, saves |
| `src/world` | City generator, sky, weather, people and their animation |
| `src/play` | Vehicle and walking physics, traffic, car shapes, crash damage, ragdolls, weapons, hands, items, gangs, police |
| `src/story` | Story Mode, its chapters and bosses, the apartment, the other place, and the endless forest |
| `src/audio` | Synthesized sound, psychedelic audio effects, playlist |
| `src/ui` | Menus, editor, HUD |
| `electron` | Desktop window and save files |

The people are built from public-domain body data (see Credits). Everything else, from the city and cars to the guns, materials and sounds, is generated by the code.

### Adding an effect

Add one entry to `EFFECTS` in `src/trip/effects.js`. The editor, saving, randomizing and shader building pick it up from there.

```js
{ id: 'stripes', cat: 'geometry', name: 'Stripes', stage: 'surface', uses: 'cb', note: 'Painted bands',
  glsl: `float b = sin(sp.x * 3. * F / S + t); INK(pal(C, D, b), step(0., b));` },
```

`stage` is `world` (bends geometry), `surface` (paints on it), `screen` (warps or recolors the picture) or `time` (uses earlier frames). The comment at the top of the file lists what each one can read.

Saves, presets and settings are stored in `%APPDATA%\PHYCE\phyce`.

## Credits

The people, their clothes and hair, and the first-person hands come from [MakeHuman](http://www.makehumancommunity.org) data, released into the public domain (CC0) and packaged in `ara3d-data`. `scripts/people` turns that data into the files in `public/people`; you only need it to change who lives in the city:

```
npm pack ara3d-data && tar xzf ara3d-data-*.tgz        # the source data
pip install numpy opencv-python rectpack
python3 scripts/people/build.py package/assets work
node scripts/people/pack.mjs work public/people
```

Everything else (city, cars, guns, wizard robes, sounds, effects) is made by the code in this repository.
