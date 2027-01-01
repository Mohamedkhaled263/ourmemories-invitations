# Cloudflare copy — the run-through

Run this against the Cloudflare copy before anything is pointed at it. Every step says what to
look at and what makes it a pass. If a step fails, stop: the GitHub Pages site is still serving
and nothing has moved.

Run it at **390 px wide** (a phone) and once at desktop width, signed out at first, then signed in
with a real couple account.

## 0. Before you start

- [ ] `https://<worker>.<subdomain>.workers.dev/` opens the landing page, no browser warning.
- [ ] The address bar shows the copy's own host. Nothing redirects to github.io.
- [ ] View source on the landing page: `<link rel="canonical" href="./">` and `og:image` relative.
      Nothing in the page mentions `mohamedkhaled263.github.io`.

## 1. Home

- [ ] Gate and hero render, fonts and photos load, no console errors.
- [ ] The footer links open the marketing pages: pricing, terms, privacy, faq, refund.
- [ ] Each of those five opens on the copy's host and its canonical is `./`.

## 2. Designs

- [ ] `/designs/` lists the designs, thumbnails load, no broken images.
- [ ] Eleven cards in the editor's design sheet, the eleventh is «الساعة الذهبية» with its picture.

## 3. Edit

- [ ] `/edit/` opens, «ابدئي دعوتك» starts an invitation.
- [ ] Occasion, colourway, names, date, venue all take input.
- [ ] A photo upload lands in the preview and survives a reload.

## 4. Publish

- [ ] «انشري وابعتي» opens the save sheet; the cloud block offers sign-in.
- [ ] Sign in (or sign up) with a real couple account, then publish.
- [ ] You get a short link of the form `…/i/?o=<order id>`, and the block says replies are on.

## 5. The guest link

- [ ] Open the `…/i/?o=<id>` link in a fresh private window: it hands off to `…/invitation/?o=<id>`.
- [ ] Open a link with a slug that does not exist (`…/invitation/?s=nope`): «الدعوة دي مش متاحة»,
      not the sample invitation.
- [ ] Open `…/i/?o=00000000-0000-0000-0000-000000000000`: the same unavailable card, no redirect.

## 6. Invitation

- [ ] The couple's own names, date, venue and colourway render. No «أحمد وسارة», no «مايو»,
      no «سميراميس», no instapay handle, unless the couple put them there.
- [ ] The tab title names the couple, or says «دعوة فرح» when the document has no names.
- [ ] Sections the document does not carry are absent, not empty: schedule, story, photos,
      guest info, gifts, venue.

## 7. RSVP

- [ ] Pick a reply, set guests, send: the confirmation appears and names the couple's own date.
- [ ] Reload the same link in the same browser: the confirmation is still there, the form is gone.
- [ ] Tap send again: nothing happens, no second row.
- [ ] In the database: exactly one row for that order from that guest.

## 8. Account

- [ ] `/my/` lists the invitation that was just published, with its link and its reply count.
- [ ] Copying the link gives the `…/i/?o=<id>` address, not the old host.
- [ ] Pausing replies makes the guest page say it is paused.

## 9. Dashboard

- [ ] `/dashboard/` opens for the signed-in account and shows the invitation.
- [ ] Signing out and back in returns to the same data — same Supabase project as today.

## 10. Both hosts at once

- [ ] The same guest link opens on the GitHub Pages copy and on the Cloudflare copy, same content.
- [ ] A reply sent on one copy shows up on the other (one database, so it must).
- [ ] Nothing in either copy links to the other host by accident.

## If something fails

Say which step and what you saw. Rollback is one command (`npx wrangler rollback`) or, if the copy
was never pointed at, nothing at all: GitHub Pages keeps serving the live site throughout.
