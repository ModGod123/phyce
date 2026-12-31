# PHYCE

A first-person and third-person city you can walk and drive, with a hallucination engine that reshapes it live. 66 effects, every one adjustable, all of them stackable.

> **Photosensitivity warning.** The game shows moving patterns, shifting color and pulsing light. Press **N** at any time to return to normal vision.

## Play

Unzip `PHYCE-2.7.0-win-x64.zip` and run `PHYCE.exe`, or run `PHYCE-Setup-2.7.0.exe` to install it. Windows 10 or 11, 64-bit, with a dedicated graphics card recommended. The game isn't code-signed, so Windows SmartScreen may ask you to confirm: choose **More info**, then **Run anyway**.

| Key | Does |
| --- | --- |
| W A S D, mouse | Walk or drive, look |
| Ctrl + W, Ctrl + S | On a motorbike: wheelie, and back wheel up under braking |
| Shift, Space, Ctrl | Sprint (hold breath with a scope, nitro in a car), jump (handbrake), walk slowly |
| F | Get in or out of any car, talk to wizards, pick things up, ride the tower lift |
| V, C | Switch camera, look behind |
| Tab | Inventory and dev menu, one key for both |
| `` ` `` / `~` | Hallucination editor |
| M | City map: click to place a waypoint |
| K | Ledger, in Dealer Mode |
| Numpad 0 | Hack menu |
| 1 to 9, mouse wheel | Item slots (the same number again puts the item away) |
| I, J | Inventory, drop what you hold |
| `,` `.` | Previous and next preset |
| `[` `]`, Alt + wheel | Weaker or stronger |
| N, X, T | Normal vision, randomize, quick effect bar (then 1 to 8) |
| B | Garage: 36 vehicles, any color |
| G, E, Q | Manual gearbox on or off, shift up, shift down. On foot, E and Q lean |
| L, H, R | Headlights, horn (siren in a police car), flip the car upright |
| Left click | Punch, shoot, throw, smoke or take what you're holding |
| Right click, R, Y | Aim, reload (or flip your car if your hands are empty), fire mode (or, with a joint in your hand, the next one in the pile) |
| P, U, Esc | Music, hide the interface, pause |
| Alt + F4 | Quit |

Every key can be changed under Controls.

## Story

Twenty-nine chapters, from the main menu. You have five dollars, a man in the park has one tab of LSD, and your couch is across the street behind the red door. After the second chapter his bag is open: everything in it costs $5, and the gangs have full pockets.

- The gold marker shows where to go. In a conversation, press a number to answer and `Esc` to skip a line.
- The story saves itself at every step. Dying puts you back at the start of the step you were on.
- Finished chapters can be replayed from the **Story** page. The one you played last is marked there, and on the Dealer page too. There are two endings, and the city stays open afterwards.
- The dev menu, the garage, the hack menu and the hallucination editor are locked in the story. Press their key and a keypad comes up; the code is **7002**, and it stays unlocked until you leave the story.
- Bosses show a health bar at the top. Each one has a trick to it, and the goal line tells you what it is.
- Story saves from version 1.5 on carry over: new chapters are slotted in and what you finished still counts.
- **N** still returns to normal vision at any moment and never blocks the story.

`node test/story.mjs` plays the whole thing twice, once to each ending.

## Dealer

A separate game mode with its own story, save and shop: **Dealer** on the main menu. Your grandmother has left you a flower shop with something else growing in the back. Twenty acts and two endings. Everything it sells is invented.

1. **Grow.** Plant nightjar on the bench in the back room and water it when it droops. It takes a couple of minutes; sleeping on the cot moves things along. How well you look after a pot decides its quality.
2. **Make.** Trim the cut leaf at the long table: strip, clip, weigh, fold and seal, all with the mouse. Later there is a candy press for Hush.
3. **Find.** Porchlights come up in the park after dark.
4. **Sell.** Buyers appear on the map as colored dots. Walk up, press F and name a price. Better goods and better friends pay more; greed sends them away. Pale dots are people who don’t know you yet: give them a taste.
5. **Fight.** Four gangs hold the corners. Take one and somebody you hire sells there for a cut, even while you’re elsewhere. Now and then a gang wants its corner back.

Press **K** for the laptop: who wants what, your stock, orders from Nadia and your corners. Selling a lot in daylight, or in front of the police, gets you noticed. Being arrested or knocked out costs some cash and some of the bags you were carrying, never what is in the back room.

The code is in `src/deal`: `goods.js` has the prices and people, `acts.js` the story. `node test/deal.mjs` plays it to both endings.

## Trippy Walks

A forest with no end. Follow the path or leave it; there is nothing to finish. The woods change every couple of hundred metres, nineteen kinds in all, and the hallucination never holds still. Press F to let your legs do the walking, `[` and `]` for weaker or stronger, `` ` `` for the hallucination editor, N for normal vision. Your pockets have a few things in them.

The forest is in `src/story/forest.js`: add a wood to `WOODLANDS`, or an effect to `VOICES`.

## Home

The red door with the two plant pots, on the east side of the park, is yours in the sandbox too. Press F on the couch to sit. Smoke stays in the room and builds up; enough of it gets you high by itself. The higher you are, the more company you have.

What you roll keeps the flower you rolled it from, and each one is its own high. **Purple Static** is heavy and violet, and hits hurt you a third less. **Lemon Fog** makes you run faster and jump higher. **Old Couch** slows everything down and heals you. There are thirty-two in the jar, each with its own look and its own effect on you. Among them: **OG Kush** steadies your aim, **Blue Dream** lets you float, **Sour Diesel** halves your reloads, **White Widow** slows the world, **Durban Poison** makes you fast, **Acapulco Gold** pays 50% more, **Pineapple Express** triples your punches, **Amnesia Haze** makes the police forget you, **Alaskan Thunderfuck** makes your punches and your guns hit harder, **Jack Herer** speeds up your feet and your reloads, **GG4** takes the edge off every hit, **Bubba Kush** heals you while nobody hears you, **Zkittlez** doubles your jump, **Tangie** speeds up your reloads, **Purple Punch** does what it says, and **Green Crack** gets you there first. The rolling table says what every one does. It also has four papers: a classic, a king size, a blunt wrap, and a **Dutchie**, a whole cigar leaf split, emptied and rolled back up, which burns longest. Real names, invented effects. The same goes for the bong. 

**Every joint is its own.** Each one you roll gets a number, and keeps its strain, its size, its grade from S to F and exactly how it came out: lumpy, tight, badly sealed or perfect. They stack in one slot. The one on top is what you see in your hand, what you light, and what decides how hard it hits. Press **Y** to send it to the bottom, or open the inventory to see the whole pile and put any of them on top. A half-smoked one stays half smoked.

**Smoke.** What you breathe out is a small fluid simulation, not a stack of pictures. It leaves as a jet, curls, rises, spreads and thins, light falls through it, and it stays where you left it while you walk round it. It follows **Effects** in the graphics settings; on the lowest setting the game goes back to simple puffs.

## Yarts

A yart is a weed cart screwed into a battery. There are two batteries, a box with a screen and a slim pen, and a cart for every strain in the jar; a cart has the same effects as the flower, and every flavor has oil of its own color. The corner store and the liquor store stock both, and alley dealers sell carts for less.

- Hold a battery and click for a pull. **R** fits the next cart and **Y** changes the heat: hotter hits harder and burns more oil. The screen shows the voltage, how many pulls you've had and how much is left.
- Click the battery in your inventory to swap carts, move a cart to the other battery, and pick the shell, the mouthpiece and the heat. A part-used cart keeps its oil when you take it out.
- Hold a cart, walk up to somebody and press **F** to sell it. Strains fetch different prices, a part-used cart fetches less, some people say no, and it's a crime if the police see.

**WHEEZE.** A made-up disposable in pink lemon or mango, sold in corner stores and liquor stores for $35. It hits twice as hard as the ordinary vape and never runs out. The face on its screen holds its breath while you pull, then coughs.

**PUFFER.** A disposable that is also a fish tank, in pink lemon or grape ice, $38. The juice is the water, and the pufferfish in it blows up as you pull. Same double hit, same endless supply.

## Gun parts

Click any gun in the inventory to fit parts to it. There are 53 parts in twelve slots, and every gun takes at least a dozen:

- **Sights:** closed and open red dots, holo sight, 2×, 3× and 6× scopes. **Muzzle:** suppressor, brake, compensator, flash hider, choke, duckbill. **Barrel:** long, heavy, ported.
- **Under the barrel:** grips and a bipod that steadies the gun while you aim and stand still. **Side:** laser, green laser, light. **Magazine:** long, fast, drum. **Stock:** recoil pad, cheek rest, shell holder. **Trigger:** gold, match, hair.
- **Ammunition:** rounds that burn, burst, stun, go through more, or leave a colored cloud. **Finish:** gold, chrome, camo, carbon, neon, gum, rust and a trippy one that never stops moving. **Charm:** six things that swing from the trigger guard.

The pistol also takes a switch that makes it fully automatic; Y goes back to single shots.

### Rolling

Press F at the coffee table, or look down at it from the couch, to roll a joint by hand: pick the bud, grind it, fold a filter, lay the paper, fill it evenly, shape it, tuck, lick, seal, pack and twist. Every step is done with the mouse and every step is graded. A good one burns slowly and evenly; a bad one runs out early.

### The bong

It stands beside the rolling tray. Sit down, look to the right and press F, or walk up to that end of the table. Fill it with water, grind, then carry pinches of flower over to the glass bowl and let them fall in. Tamp it, set it in the stem, strike the lighter, and hold to draw with the flame on the bowl. Once it glows, move the flame away and it keeps burning by itself; held there too long, it scorches. Let go when the glass turns milky, drag the bowl out and keep holding to clear it in one breath, before the smoke goes stale. Then hold it in and breathe out. How well you packed it and how full the water is change how easily it draws. Quick clicks at the end blow rings. Too much smoke, too little water or holding too long makes you cough. A party bowl is good for about three hits.

The room is built in `src/story/places.js`. Its three posters are canvases, ready to be swapped for pictures.

## Sandbox

You start with bare hands. Five wizards stand somewhere in the city; find one, press F, and they hand you free things to smoke or take. In the inventory (I) you drag items between the bag and the nine slots, or out of the window to drop them.

**Shops.** Corner stores (green, S on the map) and liquor stores (red, L) can be walked into. Buy at the counter, take a delivery job, or point a gun at the clerk. Chinese food places (orange, C) sell lo mein, orange chicken and fried rice in folded paper cartons: hold one, click to open it, then click for each bite. Five bites give back most of your health. Dealers stand by barrel fires in the alleys (yellow dots) with harder things in the coat.

**Money.** Deliveries, robberies and gang fights pay. While study pills are working, everything pays double.

**Out of town.** The boardwalk and its big wheel are to the north, the farms to the south, the outer docks to the east and the airfield to the west.

Cars have drivers, and sometimes passengers. Shoot the driver and the car rolls to a stop. Stop next to one and press F to take it.

People notice a gun pointed at them. Most put their hands up or run, and a few fight back. While their hands are up, press F to take what they have; with nothing in your hand, F talks to them. Drivers may hand over the car.

Where you hit someone matters. A leg shot trips them or leaves a limp, and two bad legs leave them crawling. An arm shot can make them drop their gun and spoils their aim. A gut shot doubles them over and may bleed out. Some people stagger a few steps before they fall. **People** in the dev menu sets how strong this is, or turns it off.

Cars hit you too. A slow one knocks you over, a fast one kills you, and a motorbike throws you off when it hits something.

**Reloading.** Run a gun dry and the empty magazine drops at your feet, a new one comes up from your belt, and a hand works the slide or the handle. Reload early and you keep the old one, which is quicker. The revolver tips out its cases and takes six at once.

Press Tab, then **Dev menu**:

- **Items** gives you any of 79 things. Guns: pistol, revolver, stun gun, SMG, shotgun, sawn-off, assault rifle, battle rifle, machine gun, minigun, sniper rifle, grenade launcher, rocket launcher, hand cannon, machine pistol, bullpup, marksman rifle, drum shotgun, crossbow, rail gun, flamethrower, and Chow Chow Mein. Also a bat, a knife, a machete, grenades and molotovs, everything there is to smoke, sniff or swallow, and naloxone, which reverses an opioid overdose. Opioids add up: take too many and you stop breathing.
- **Cheats** has invincibility, one-hit kills, endless ammo, flying, hover car, endless nitro, speed, jump, gravity, slow motion and more.
- **Go to** takes you to any landmark.
- **Gun feel** scales recoil, kick, spread, sway and how fast the view settles, and fits parts to your guns.
- **Spawn vehicles** has all 42, in any color. Six are hyper cars (Event Horizon, Seraph, Kilowatt Nine, Mantis R, Red Shift and Nocturne). They never appear in traffic or in the garage; this list is the only place to get one.
- **Tune my car** sets power, grip, brakes, balance, ride height, springs, gearing, downforce, wheels, underglow and nitro, with ready-made setups.
- **People** sets the chance that someone fights back when punched (10% to start) or held at gunpoint (8%), head size, crowds and riots.
- **Police and gangs** switches each on or off, sets your wanted level, and starts fights.
- **Crashes** also sizes explosions: fireball, debris, smoke, shake and shockwave. It adjusts how cars bend: softness, strength, springiness, dent size, fragility, and what is allowed to break. Creasing, shunting, sparks, cabin strength and how much a crash hurts you have their own sliders. Presets run from Realistic to Tank, Jelly and Demolition derby.
- **Blood and gore** sets how much blood, how far it sprays, its color, how long it stays, and whether arms, legs and heads come off. Blood is a liquid: it pools, spreads, runs down walls, dries, and gets carried on shoes and tyres. Runniness, drying time and bleeding are adjustable, or switch the liquid off for flat stains. Presets run from None to Ridiculous, and Paint replaces it with color. The same page is in Settings.
- **Substances** sets how strong and how long each one is. Normal vision (N) ends all of them at once.
- **Visuals** has night vision, thermal, VHS, comic, pixel and noir filters, plus wireframe.

Crash, gore and substance settings are saved. Cheats switch off when you close the game.

## Map

The city is 1.3 km across. Around the old center are the Neon Strip, Marrow Hills, the harbor and Stunt Flats, which has ramps. Press M, drag and zoom, and click anywhere to set a waypoint. The route follows the streets, shows on both maps with the next turn, and redraws as you move.

## Chow Chow Mein

An open box of noodles and a pair of chopsticks, sold under the counter at the Chinese food shops and free in the dev menu. Hold the left button to flick noodles as fast as your wrist allows. Hold the right button to wind up a big ball, then click to throw it: it bursts, and anyone close goes over. Noodles hang on people, ride along on cars and stick to walls, and anybody who walks over them on the floor may slip. R tosses the box over your shoulder and opens a new one.

## Motorbikes

A bike turns because it leans. Steer and it rolls into the corner, faster at low speed than at high; let go and it stands up. Braking in a corner stands it up too and runs you wide, too much throttle lets the tail step out, and Space slides it. In the air, W and S tip the nose.

## Hacks

Numpad 0 opens boxes, skeletons, names, health bars and lines on people through walls (ESP), an aimbot, a triggerbot, no recoil, no spread and flying. Each has its own settings. **Bunny hop** keeps you jumping while you hold Space: every hop is faster, up to the limit you set, and you steer in the air.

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
- **Quality:** effects, edge smoothing (FXAA, 2× to 8× MSAA, or both), textures, particles, smoke, render resolution, steady frame rate (lowers the resolution when the game slows down), view distance, detail distance, crowd size
- **Comfort:** field of view, camera motion, look smoothing, flash limiting, and which event messages appear (all, important ones, or none)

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
| `src/deal` | Dealer Mode: goods, plants, the two work tables, the back room and its story |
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
