# Face ideas (not implemented)

Ideas for more facesjs features and face types. Nothing here is built. No accessories or equipment (headbands, goggles,
glasses, jewellery, piercings, sleeves, masks): only the face, head, hair and body themselves. Tattoos are body art, listed
separately at the end.

Difficulty: **S** = an SVG part only (append a `fork-` part, add it to the gallery/editor lists); **G** = also a generator or
rule change (`faceStyles.ts`, `faceAging.ts`, `faceEvents.ts`, `addRelatives.ts`); **R** = renderer work (a new layer, a
per-face derived SVG like the jaw fit, or a new `face.fork` field).

## What exists

- **facesjs 5:** heads head1-18 (+ female), ears ear1-3, eyes eye1-19, eyebrows eyebrow1-20, noses nose1-14 + honker,
  pinocchio, small, mouths ~17 (smile, angry, side, straight, ...), facial hair ~60 (beards, goatees, chin straps,
  mustaches, sideburns), hair ~60 (+ female) and hairBg (long hair, shaggy), eye/smile/misc lines (forehead, chin,
  freckles, blush), bodies body1-5, fatness, skin and hair colour palettes per race, head shave shadow.
- **Fork parts** (`src/common/faceParts*.ts`): heads (long, v-chin, square, angular, strong chin); ears (attached,
  cauliflower, detailed, large, lobe, pointed, protruding, round, small); eyes (almond, deep, downturned, hooded, intense,
  light iris, monolid, narrow, round, smiling, tired, upturned); brows (angry, arched, bushy, peaked, s-curve, short, slit,
  straight, tapered, thick-straight, thin, unibrow, worried); noses (bridge, bulb, button, crooked, flat, hooked, long,
  pointed, roman, soft, upturned, wide); mouths (bite-lip, frown, gap, grill, grin, gritted, lips, pursed, shout, smirk,
  tongue, ...); skin/lines (acne, scars on brow/cheek/chin/lip/nose, mole, forehead lines, crow's feet, lid crease,
  under-eye, dimple, deep/double smile lines); ~25 facial hair styles; ~90 hair styles (fades, waves, twists, locs,
  braids, cornrows, afros, crops, long styles, thinning/receding stages, dyed and designs); hairBg long parts; bodies
  (broad, lean). Tattoos: face, teardrop, neck, shoulder, arm script.
- **Rules:** hair texture by skin, rarity tiers, age fit, dyed share, staff looks, face aging (hairline, grey, lines,
  fullness, beard growth), style and life events with `HAIR_NEIGHBOURS`, family hair-loss/greying genes, facial hair
  fitted to the jaw, face history per season, injury bandage / mask.

## Head and face shape

| Idea                                                            | Why                                                                | Diff.                | Risk                                                                            |
| --------------------------------------------------------------- | ------------------------------------------------------------------ | -------------------- | ------------------------------------------------------------------------------- |
| Round / wide-cheek head, pear (wide jaw) head, narrow long oval | facesjs heads cluster around one oval; real rosters range far more | S                    | Hair outlines are drawn for facesjs' skull: check every hair at the temples     |
| Separate jaw width vs cheekbone width (two sliders, generated)  | Gives "same head, different bones" variety without new hair fits   | R                    | Needs a head path generator; jaw fit must read it (it already reads head paths) |
| High cheekbone shading / hollow cheeks (lean players)           | Reads lean/athletic at a glance; ties to body build and age        | S, G for weight link | Faint on dark skin (as `nose-soft`)                                             |
| Prominent brow ridge / heavy forehead                           | Common in tall athletes, adds "tough" faces                        | S                    | Overlaps brows                                                                  |
| Cleft chin, double chin (only with high fatness, older)         | Cheap realism; double chin is a natural aging/weight step          | S / G                | Must sit under facial hair layer                                                |
| Head size relative to body (small head on big frame)            | Tall players often look small-headed                               | R                    | Changes every overlay's scale                                                   |

## Eyes, brows, nose, mouth, ears

- **Eyes:** epicanthic fold variant distinct from monolid; heavy upper lid (sleepy, older); wide-set / close-set (offset
  only, R: eye distance is fixed); asymmetric eyes (one slightly lower); bags as an aging step (lid-crease/under-eye exist,
  make them age-driven, G). Iris colours: hazel and blue rare by region (G, ties to regional realism). Risk: eye colour
  barely shows at 40 px.
- **Brows:** greying/whitening brows with age already follow hair; add **thinning outer third** with age (S + G), scarred
  gap brow exists; **high-arched straight-across** (S).
- **Nose:** broken-and-set flattened bridge (boxers/bigs), nose with visible nostrils (wide alar base), long narrow
  aquiline, nose widening slightly with age (G, small per-decade change). Mostly S.
- **Mouth/lips:** full lips, thin upper lip, wide mouth, overbite, missing tooth (rare, contact sports), gap is there;
  lip shape by region at generation (G). S each. Risk: mouths overlap mustaches; check with every facial hair.
- **Ears:** ear angle (low-set), earlobe creases with age (S, G), ear hair for older staff (S, staff only).

## Skin details

| Idea                                                                         | Why                                                                                        | Diff.        | Risk                                                                                  |
| ---------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------ | ------------ | ------------------------------------------------------------------------------------- |
| Freckle density levels (light/medium/heavy), sun spots with age              | facesjs has two freckle patterns; density tied to light skin + red/blond hair is realistic | S + G        | Same layer as other miscLine marks (only one miscLine): needs a second skin layer (R) |
| Second skin-detail layer (`face.fork.skin`)                                  | Today one miscLine slot means scar OR freckles OR forehead lines                           | R            | Every renderer path and face history must carry it                                    |
| Moles in different spots (cheek, upper lip, chin)                            | Single mole spot repeats across rosters                                                    | S            | Tiny at 40 px                                                                         |
| Vitiligo patches (rare, depigmented patches round eyes/mouth/hands)          | Real and visible on some athletes                                                          | S + G (rare) | Must be respectful: no comedic shapes; patches progress slowly (aging)                |
| Acne marks / pitted cheeks after acne clears (some ex-acne players)          | Natural follow-on of the existing acne rule                                                | G            | Low                                                                                   |
| Rosacea / flushed cheeks (light skin, older)                                 | Aging variety                                                                              | S + G        | Easy to read as blush/makeup                                                          |
| Wrinkle refinement: nasolabial depth, neck lines, frown lines between brows  | Aging currently uses 3 line kinds                                                          | S + G        | Clutter at thumbnail size                                                             |
| Under-eye darkness for heavy-minute seasons / after long injuries            | Narrative tie-in                                                                           | G            | Could look like illness; keep subtle                                                  |
| Battle scars after specific injuries (eyebrow cut after `Facial Laceration`) | Uses existing injury data like the nose bandage                                            | G            | Permanent changes need history snapshots (already exist)                              |

## Hair

- **Textures/styles:** low-cut 360 waves with a part line, taper with a sponge-twist top, mini twists (two-strand), two
  strand twists into **starter-loc stages** (G: an aging path twist → starter → locs), curtain bangs (straight, young),
  buzz-with-line-up for straight hair, crew cut with a side part, Ivy League, slicked side part (era), short spiky gelled
  (2000s), shag (1970s), afro with a pick-out shape (1970s), cornrows into a ponytail, Caesar with a fade on straight hair,
  textured crop with a skin fade (European/Balkan), dreadlock bun, half-shaved / undercut on curly hair. Mostly S each.
- **Hairlines:** a hairline layer independent of the style (R): widow's peak, rounded, straight/lined-up, M-shaped
  recession, high forehead at a young age. Today hairline steps swap the whole hair id; a separate hairline mask would let
  every style recede (big realism gain, big job).
- **Grey patterns:** temples first, salt-and-pepper speckle, white streak (exists), grey beard while hair stays dark
  (exists). Temple-first greying needs per-region colour (R).
- **Era appropriateness (G):** a weight curve per style by season (e.g. high-top peaks 1985-95, cornrows 1999-2008, man
  bun 2012-18, twists/curtains 2018+) for historical and random-debut leagues. Risk: stereotyping if curves are too strong;
  keep every style possible in every era.
- **Ethnic/regional realism (G):** texture mix by nationality/region rather than only facesjs race (curly share in Latin
  America and Mediterranean, straight in East Asia, coily West Africa/US). Risk: must stay probabilistic, never
  deterministic; review with care.
- **Risk generally:** hair over the ears hides ear parts; new outlines must be checked against headbands (as the batches
  did) and the hat hiding rule.

## Facial hair

Chin curtain (Amish-style, rare), soul patch alone, "Balbo", extended sideburns / mutton chops (with mustache variants),
patchy teen mustache (age 17-21 only, G), neck beard with stubble line, braided long beard (rare), groomed short boxed with
a hard cheek line, beard with a grey chin stripe (G, aging). All S; keep paths the jaw fit can read.

## Expressions

- A small set of expression **presets** combining brow + eye + mouth (focused, smiling, grimace, stoic) chosen per context:
  the box score/player page could show a smile after a win streak or awards, a grimace while injured (G + R: derived at
  display time like the nose bandage, never stored). Risk: emotional readings of real-ish people; keep subtle and opt-in.
- Asymmetric smile / smirk exists; add a closed-eye laugh (S).

## Age features

Ear and nose growth after 60 (staff, retired), sagging jawline, thinner lips, liver spots, bushier brows in old age,
visible neck cords, receding gums show in a smile. Mostly S + G via the aging pipeline (stages keyed by age, like lines).
Risk: faces in face history must rebuild deterministically (use the existing seeded draws).

## Body, neck and shoulders

Neck thickness (lean/thick, tied to weight and position: centres and bigs thicker), trapezius slope, shoulder width
relative to head, long neck for tall thin players, visible collarbones on lean frames. Mostly R (body is one layer with a
jersey on top) or new body parts (S) driven by height/weight (G). Risk: jerseys are drawn over the body: every jersey
style must still fit.

## Generation rules

- **Family resemblance (G):** relatives already share hair-loss and greying genes; extend to nose, ears, brow, eye shape
  and head with ~60% inheritance, mutation otherwise. Twins: identical except hair/beard style. Low risk; big storytelling
  payoff.
- **Position/body correlation (G):** heavier faces for bigs, leaner for guards (already partly via weight); keep weak.
- **Style trends within a team (G):** small chance a teammate copies a star's style the season after a title (style
  events with a team influence). Risk: league-wide clustering if it feeds back.
- **Life events (G):** wedding season → cleaner look; retirement → beard grows, hair shorter (exists partly); comeback from
  long injury → new look; playoff beard that gets shaved after elimination/title.
- **Variety guard (G):** cap how many players on one team share a hair id, so rosters look less cloned.

## Body art (tattoos, listed separately)

Existing: face, teardrop, neck (two), shoulder, arm script. Ideas: sleeves that build up over seasons (G: one piece every
few seasons from 21, per-player seeded), hand/knuckle tattoos (hidden at most sizes, skip), chest piece showing above the
collar, behind-the-ear small tattoo, team-colour tattoo after a title (G). Risk: frequency should stay realistic and not
tie to ethnicity; face tattoos stay rare.
