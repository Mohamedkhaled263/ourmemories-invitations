# Fix package — editor sheets (text sheet going blank, edits not coming back)

Three files, replace as-is:

- `kit/assets/editor.js` — text sheet rebuilt as a list + one section open at a time; the resume button wired up again.
- `kit/assets/editor.css` — sheet body scrolls inside the sheet; styles for the new list rows; veil no longer uses backdrop-filter.
- `kit/assets/invite.js` — only one music pill exists at a time.

Nothing else changes. No schema, no links, no templates touched.

## What was wrong
1. The text sheet rendered all 9 sections' fields in one 8,349px scroll container. The sheet body stopped painting once the content passed a few hundred pixels, so the sheet looked empty while the fields were there.
2. The "افتح آخر دعوة عدّلتها" button called a boolean instead of a function (`showStart(resume)` vs `showStart(!!saved, fn)`), so reopening a saved invitation threw and showed nothing. Edits were saved all along; nothing could load them back.

## What it does now
- الكلام والأفكار opens a list: أسماء العروسين، التاريخ والمكان، then one line per section showing what it says now.
- Tapping a line opens just that section; "‹ كل الأقسام" goes back; reorder and delete live at the bottom of the section they belong to.
- Values save on every keystroke and come back after closing the browser and reopening the editor.

## Test on the phone in two minutes
1. Open /edit/, pick a design, open الكلام والأفكار — you see the list, readable.
2. Tap أسماء العروسين, change the name, close the sheet: the invitation behind shows the new name.
3. Reload the page, tap "افتح آخر دعوة عدّلتها": the name is still there.
