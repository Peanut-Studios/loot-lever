# Making a plush (looks.js)

Every prize is a round squishy plush: a ball with a face, plus the few features that make it THAT thing. Think of the round collectible plush toys in real claw machines. One function per prize id in `game/js/looks.js`, drawing with the kit in `game/js/plush.js` (read its comments: every method is documented there).

## The space
- The body is a ball of radius 1 at the origin. The physics treats the prize as exactly that ball, so keep the mass of the plush inside radius about 1.0 and let only light things stick out (ears, horns, tails, hats, wings), no further than about 1.5 from the centre.
- +y is up, +z is the face, +x is the viewer's right when the plush looks at you.
- Angles on the body: `lon` degrees around (0 = face, 90 = +x side, 180 = back), `lat` degrees up from the equator.
- Rotations are `rot: [x, y, z]` in degrees.

## Rules of the style
1. It must read at 60 pixels. Big simple shapes, few colours (2 to 4), one clear idea. Small detail is wasted.
2. Always a face: `k.eyes(...)` and usually `k.mouth(...)`, often `k.blush(...)`. The face sits low and wide (eyes around lat 8 to 16, gap 18 to 26) which is what makes it cute.
3. Keep it a ball. A fish is a ball with fins and a tail, a rocket is a ball with a nose cone and fins, toast is a ball in a toast-shaped slab. Do not build realistic anatomy.
4. Soft colours for cloth; use `mat: 'shiny'` for eyes, noses, metal, glass, icing; `mat: 'glow'` for things that light up (flames, halos, neon, glowing eyes). Use glow sparingly.
5. Rarer prizes are fancier: commons are simple, legendaries have an accessory or two (crown, cape, weapon), mythics have a special finish: return `{ finish: 'gold' }` or `{ finish: 'pearl' }` from the function and add glowing bits.
6. Budget: under about 9,000 triangles a plush (the sheet prints the count), and at most about 40 parts.
7. Everything must look right from the front, the side, the back and above: the prizes tumble. Put the tail on, colour the back.
8. Left and right: build one side inside `k.mirror(() => { ... })`.

## The kit in one screen
```js
k.body(color, s?)                          // the ball. s = [sx, sy, sz] to squash it a little (stay within 0.85..1.1)
k.ball(pos, s, color, o?)                  // ball or egg, s = radius or [rx, ry, rz]
k.cone(pos, r, h, color, o?)               // tip up; pos = centre of the base; o.r2 = top radius (a cut cone)
k.tube(pos, r, h, color, o?)               // rounded stick from pos going up by h
k.ring(pos, R, r, color, o?)               // doughnut lying flat; o.arc degrees for part of one
k.box(pos, [w, h, d], color, o?)           // soft-edged box
k.disc(pos, r, t, color, o?)               // flat disc lying flat, r or [rx, rz], thickness t
k.cap(lon, lat, size, color, o?)           // colour hugging the body around a direction (size = half angle; o.from for a ring; o.lift)
k.band(lat0, lat1, color, o?)              // a stripe around the body (o.rot to tilt it)
k.patch(lon, lat, w, h, color, o?)         // an oval sewn on the surface (o.out thickness, o.turn roll, o.r radius of the ball it sits on)
k.mirror(() => { ... })                    // also add everything mirrored in x
k.group(pos, rot, scale, () => { ... })    // move / turn / scale a bunch of parts as one (a hat, a second head)
k.face(lon, lat, r, () => { ... })         // inside: x right, y up, z out of the surface. For drawing on the body:
k.stitch(cx, cy, R, thick, a0, a1, color)  //   a curved stitch (part of a circle, degrees, 0 = right, 90 = up)
k.bar(cx, cy, len, thick, angle, color)    //   a straight stitch
k.eyes(style, o?)   // 'dot' 'big' 'sleepy' 'happy' 'button' 'angry' 'x' 'glow'; o: gap, lat, size, color, r
k.eye(style, lon, lat, size, color, r)     // one eye
k.mouth(style, o?)  // 'smile' 'cat' 'open' 'o' 'line' 'frown' 'fangs' 'tongue' 'grin'; o: lat, lon, size, color, r
k.nose(color, o?)   k.blush(color, o?)   k.whiskers(color, o?)
k.at(lon, lat, r?)                         // a point on (or off) the body, for placing things
```
`o` everywhere: `{ rot: [x, y, z], mat: 'soft' | 'shiny' | 'glow' }`.

## Checking your work (do this, every plush)
```
node tools/plush_sheet.mjs pets          # one machine: build/plush/pets.png
node tools/plush_sheet.mjs bear kitty    # just these
```
The sheet shows each prize from the front, three quarters, the side and the back, with its hint. Open the PNG and look. Ask: would I know what it is without the label? Is the face cute? Does anything float, poke through or vanish from behind? Fix and render again. `bear` and `kitty` in `looks.js` are the reference for the style and the level of detail.
