# GEDCOM Desk

## What this is
GEDCOM Desk lists the people in a family's GEDCOM who aren't on WikiTree yet, by comparing the GEDCOM with a CC7 Views export, and lets a team share the work through a Google Sheet. It is for WikiTree members working on a WikiTree Challenge, a One Name Study, or any shared GEDCOM.
Type: standalone app
Repository and branch for pull requests: robinson27225/gedcom-desk, main

## WikiTree account and editing rules
- Never sign in to WikiTree, use my WikiTree account, or work in a browser
  that is signed in to it. (Help:AI Policies)
- This app may find profiles, open a profile for editing, and draft a change.
  It must never save a change. A member reviews and saves it.
  (Help:Semi-Automated Editing)
- Anything that edits by itself is a bot and needs approval from the WikiTree
  Team and community before it is even tested. (Help:Bots)

## Data rules
- Use the WikiTree API: https://api.wikitree.com/api.php
  Do not scrape wikitree.com pages.
- Send appId=GEDCOMDesk with every request. Use only letters, digits,
  underscores, and hyphens.
- Limits for each user: 200 requests a minute and 4,000 an hour.
- Use getPeople to load many profiles in one request.
- Do not load more than 100 profiles without a click from the user. If it could
  be 1,000 or more, load them in pages, with a click for each page.
- If a feature shows on every profile page, or could make many requests, wait
  for a click before loading anything.
- WikiTree+ API (plus.wikitree.com), only to search or count across many public
  profiles:
  - Form: https://plus.wikitree.com/function/FUNCTION/GEDCOMDesk.json?parameters
  - One request at a time. Wait for the answer before sending the next one.
  - Combine requests. One large request is better than many small ones.
  - Show the user the date of the data (debug.dataDate).
  - HTTP 429 means the network is blocked. Do not retry. Show the page it
    returns, which explains how to get unblocked.

## Privacy and safety
- Test only with public profiles of people who are not living, such as Clemens-1.
- Never store, log, or share information from private profiles.
- When a profile is private, tell the user. Do not leave it out silently.
- People who may be living (no death recorded, and born in the last 100 years)
  are never shown, sent to the sheet, or exported. Say how many were left out.
- The GEDCOM and CC7 files stay in the browser. Only a work list the user sends
  goes to the shared sheet.
- Never ask users for their WikiTree password. Use the API's clientLogin, which
  sends them to api.wikitree.com to sign in.
- Never put passwords, tokens, or cookies in code, comments, or commits.
- The app must not be commercial.

## How to work with me
- My experience: beginner. I don't run code. Explain changes in plain language,
  and give me finished files to upload, with the list of files that changed.
- Give me a plan and the list of files before you edit anything.
- Work on a branch, in small steps.
- Ask before you add a library, delete a file, change shared code, or push.
- Do not send requests to WikiTree or WikiTree+ in a loop from your own tools.
  Say how many requests the code will make, and let me test it.
- Before I publish or open a pull request, remind me to get a code review in a
  new session.
- Never guess an API action or parameter. Quote the documentation, or say that
  you could not confirm it.
- wikitree.com refuses automated visits. If you need a Help page, ask me to
  paste the text.
- Bump VERSION in js/config.js and add a CHANGELOG.md entry with every change.
- The sheet's script is Code.gs.txt. When it changes, SETUP.txt must say the
  script needs updating and redeploying as a new version.

## Read first
- API: https://github.com/wikitree/wikitree-api
- It will run at https://apps.wikitree.com/apps/robinson27225/gedcom-desk/
- The server can run Python, Perl, and PHP.
- Name the main page index.html or index.php.
- Show the version number and credits in the footer.
