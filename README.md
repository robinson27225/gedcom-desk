# GEDCOM Desk

GEDCOM Desk compares a family's GEDCOM file with a CC7 export from CC7 Views, and lists everyone in the GEDCOM who isn't on WikiTree yet. For each person it shows which relative on WikiTree to add them from, the fields and biography ready to paste, and a page that WikiTree Sourcer can read with Save Person Data.

A team can share the work: one person sends a work list to a shared Google Sheet, and everyone opens it in GEDCOM Desk to claim people, mark them done, or skip them. Lists can be filtered by degrees from a WikiTree profile, such as a WikiTree Challenge guest.

It runs at https://apps.wikitree.com/apps/robinson27225/gedcom-desk/

## Files
- `index.html`, `css/`, `js/`: the app. Upload these to the Apps server, keeping their folders.
- `Code.gs.txt`: the Google Apps Script for the shared sheet. See SETUP.txt.
- `SETUP.txt`: how to set up the sheet and its script, and how to update them.
- `CHANGELOG.md`: what changed in each version.
- `sourcer-support/`: the WikiTree Sourcer change that lets Sourcer read GEDCOM Desk (pull request #574 on RobPavey/wikitree-sourcer).

## Privacy
The GEDCOM and CC7 files are read in the browser and are not uploaded. People who may be living (no death recorded, and born in the last 100 years) are left out of everything shown, sent, or exported. Only what someone chooses to send as a work list goes to the shared sheet. Before it is sent, the WikiTree API is asked, without a sign-in, which of the WikiTree IDs are public (one request for up to 100 IDs), and the others are left out. The list never has names from WikiTree.

## License
MIT License. See LICENSE.
