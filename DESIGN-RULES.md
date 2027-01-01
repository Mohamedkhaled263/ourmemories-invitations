# The five fixed rules

These come from the owner and hold for every invitation design, current and future.
A design that breaks one of them is wrong, however good it looks.

1. **No boxes around text.** Words sit directly on the background, always. No
   cards, no panels, no rounded rectangles, no frames drawn round a block of
   text. Rules, hairlines, ornaments and the physical objects (the envelope, the
   wax seal, a photo) are not boxes; a bordered container holding words is.
2. **The intro is full screen.** The opening - the envelope that opens - fills the
   viewport, edge to edge, on the guest's phone.
3. **It is real graphic design.** Every line follows the same typographic system:
   an eyebrow, a rule, a display face for names and headings, one accent colour,
   one ornament language. No line is left as plain body text on the page.
4. **Three parts, in this order and no other.** الدخلة (intro), البودي (body),
   الحاجات اللي في الآخر (the closing items). Sections do not move between the
   parts; inside the body they can be reordered.
5. **Photos live inside the page, and the client places them.** A photo can sit
   after any section, full bleed, no frame and no caption box. The album is only
   one of the places a photo can go.

## What this changed

- `invitation/index.html`: the `?frame=baroque` variant drew a rectangle around
  the Time & Place text; it is gone, and the chandelier ornament stays. The cream
  panel behind the letter-card words on the intro is gone too: the names sit on
  the envelope itself, held by spacing and one hairline. The OUR MEMORIES strip
  under the gate's button is gone; the brand mark lives in the footer. The page
  is marked up as the three parts (`data-part="intro|body|close"`). Two photos
  now sit inside the page: one after the invitation line, one before the RSVP,
  both full bleed (`figure.om-band`, `data-slot`).
- `kit/assets/invite.js`: `photosSection` renders only the photos left in the
  album; every photo marked `where:"inline"` is dropped in as a full-bleed band
  after the section named in `after`.
- `kit/assets/editor.js`: every photo in the album panel now carries a placement
  control - "في الألبوم" or "صورة كبيرة بعد: <section>" - so the client chooses
  where each photo goes.
- `kit/assets/base.css`: `.inv-band`, the full-bleed placed photo.
