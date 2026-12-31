# Movie List

One link per movie for a WhatsApp group. People add their own name, pay by Bizum and mark it as paid. The organiser checks the money and copies the list back to WhatsApp.

The site does not touch any money and cannot see Bizum payments. "Paid" is what the person says. "Received" is what the organiser confirmed.

## Turn on sharing (once, about 5 minutes)

Until this is done the site runs in practice mode, and lists stay on one phone.

1. Create a new Google Sheet, for example "Movie List data". Keep it private.
2. In the sheet, open **Extensions > Apps Script**. Delete what is there and paste all of `backend.js`.
3. Recommended: put a code between the quotes in `ORGANISER_CODE = ''`, so only organisers can create lists. Change it only in Apps Script, because this repository is public.
4. Press **Deploy > New deployment**, choose type **Web app**, set "Execute as" to **Me** and "Who has access" to **Anyone**, then deploy and allow access.
5. Copy the web app address (it ends in `/exec`) into `const API = ''` in `index.html`.

If you change the script later, use **Deploy > Manage deployments > Edit > New version**, so the address stays the same.

## Good to know

- Anyone with a movie's link can see its names, who has paid and the Bizum number, as in the WhatsApp group.
- People can only change entries added from their own phone and browser. The organiser can change any entry.
- The private organiser link gives full control of one movie. A lost link can be rebuilt from the sheet: `#<id>.<key>` after the site address.
- "Got it" in the organiser’s list means the money arrived.
- Everything is in the Google Sheet. Delete old rows there when a movie is over.

## Files

- `index.html`: the page
- `whatsapp.js`: reads and writes the WhatsApp messages
- `backend.js`: the rules and the Google Sheet storage
- `node --test`: runs the tests
