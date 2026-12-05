# Saturn — Abraxas Productions

The website for Abraxas Productions, Inc. (Brandon Auman). It's a static site for GitHub Pages: there's no build step and no database.

## What's on the page

As you scroll, you climb through the Gnostic cosmos:

1. **Hero:** a real-time Saturn with shadowed rings and orbiting ring dust. The title comes apart as you leave.
2. **The Name:** the letters of ΑΒΡΑΣΑΞ arrive one by one, and their Greek number values add up to **365**, Basilides' 365 heavens.
3. **Mission:** the statement lights up word by word.
4. **The Ascent:** a flight through the seven planetary spheres (Moon → Saturn). The real Saturn returns for the seventh gate, which belongs to Ialdabaoth. Then the **Ogdoad** opens.
5. **The Slate:** an iris opens on the featured project. Each project has a trailer player.
6. **The band and the Sigil:** Greek names from Abrasax gems slide across the page. The Abrasax gem turns inside its inscription.
7. **Company, recognition, contact.**

Visitors who set *reduced motion* get every scene laid out still and readable.

## Editing (no code)

Open **`/admin/`** on the live site and sign in with email and password. Every word, every project, the stills and the trailers can be edited there. You can delete a project or untick **Published** to hide it. Each **Publish** saves a commit to this repository, and the site updates about a minute later.

**First time only:** the editor shows a setup screen. You need a GitHub *fine-grained* token for this repository only, with **Contents: Read and write**. The setup screen walks you through it. You paste the token once, together with the first email and password. The token is encrypted with a key that only the email and password can open (PBKDF2-SHA256 with 600,000 rounds, then AES-256-GCM), and it's stored in `admin/vault.json`. Emails are never stored in readable form. More logins can be added under **Logins**.

**Forgotten password:** use *Forgot your password?* on the sign-in page with the one-time **recovery code** shown when the login was made. Other options are to have another signed-in person use **Logins → Reset password**, or, as a last resort, start the logins over with a new GitHub token.

The vault file is public, like everything in a Pages repository, so its safety rests on the password. Use 12 characters or more; a short sentence works well.

## Trailers

In **Slate & trailers**, set a project's *Trailer → src* to one of:

- a YouTube link,
- a Vimeo link (unlisted links work too), or
- an uploaded video file (use the upload button; 50 MB maximum).

Until a project has a trailer, its still shows **"Trailer coming soon"** and there is no dead click.

## Turning on GitHub Pages

Settings → Pages → *Deploy from a branch* → `main` / `/ (root)`. The site will be at `https://marcusg999.github.io/Saturn/`.

## Files

```
index.html, styles.css, app.js   the page
lib/scenes.js                    the scroll scenes (GSAP ScrollTrigger + Lenis)
lib/trailer.js                   the trailer player
content/site.json                all page copy        ← edited by /admin
content/slate.json               projects + trailers  ← edited by /admin
admin/                           the editor and its encrypted vault
assets/                          stills, gem, Ogdoad plate, fonts, uploads
vendor/                          three.js r169, GSAP 3.12.5, Lenis
```
