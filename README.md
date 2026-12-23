# GEDCOM Desk

GEDCOM Desk has two modes.

**Compare with WikiTree** needs only a GEDCOM file (GEDCOM 5.5.1 or 7, including zipped .gdz files). It searches WikiTree for each person, a few at a time, and shows the possible matches beside the person's family in the GEDCOM. A member decides which are the same person. Once a person and their close family are reviewed, a member with the right level and certification can open WikiTree's add-person form with a draft. GEDCOM Desk never saves anything on WikiTree. The member reviews the draft and saves it there.

**Shared work** compares a family's GEDCOM file with a CC7 export from CC7 Views, and lists everyone in the GEDCOM who isn't on WikiTree yet. For each person it shows which relative on WikiTree to add them from, the fields and biography ready to paste, and a page that WikiTree Sourcer can read with Save Person Data.

A team can share the work: one person sends a work list to a shared Google Sheet, and everyone opens it in GEDCOM Desk to claim people, mark them done, or skip them. Lists can be filtered by degrees from a WikiTree profile, such as a WikiTree Challenge guest.

It runs at https://apps.wikitree.com/apps/robinson27225/gedcom-desk/

The test copy, in the `gedcom-desk-2` folder, uses WikiTree's development site, dev-www.wikitree.com. TEST_SITE in `js/config.js` sets this.

## Files
- `index.html`, `css/`, `js/`: the app. Upload these to the Apps server, keeping their folders.
- `js/core.js` reads the files, `js/app.js` runs Shared work, `js/compare.js` and `js/review.js` run Compare with WikiTree, `js/member.js` signs a member in, and `js/wbe-match.js` has the likely and unlikely match rules.
- `tests/`: automatic checks, run with `node --test`. Don't upload these.
- `Code.gs.txt`: the Google Apps Script for the shared sheet. See SETUP.txt.
- `SETUP.txt`: how to set up the sheet and its script, and how to update them.
- `CHANGELOG.md`: what changed in each version.
- `sourcer-support/`: the WikiTree Sourcer change that lets Sourcer read GEDCOM Desk (pull request #574 on RobPavey/wikitree-sourcer).

## Privacy
The GEDCOM and CC7 files are read in the browser and are not uploaded. A search sends one person's name and birth or death date to the WikiTree API. Match decisions are saved in the browser as WikiTree IDs, with any sources the member types. While a member is signed in, searches can include private profiles they have access to. Those profiles are marked, and nothing about them is saved or exported. A progress file holds match decisions, typed sources, and added death dates, and is saved only on the member's own computer. Signing in happens at api.wikitree.com, and the browser keeps only the member's user ID and WikiTree ID. People who may be living (no death recorded, and born in the last 100 years) are left out of everything shown, sent, or exported. Only what someone chooses to send as a work list goes to the shared sheet. Before it is sent, the WikiTree API is asked, without a sign-in, which of the WikiTree IDs are public (one request for up to 100 IDs), and the others are left out. The list never has names from WikiTree.

## Credits
The likely and unlikely match rules, and the idea of showing each match's sources and family, come from Suggested Matches Filters by Ian Beacall in the [WikiTree Browser Extension](https://github.com/wikitree/wikitree-browser-extension) (MIT License).

## License
MIT License. See LICENSE.
