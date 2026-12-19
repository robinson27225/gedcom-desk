GEDCOM Desk and WikiTree Sourcer
================================

What it does
When a person is open in GEDCOM Desk's detail panel, the page holds that person as JSON in
<script type="application/json" id="gedcom-desk-person-data">. A new Sourcer site called
"wtagedcom" reads it and treats the person as a profile, so the Sourcer menu shows
Save Person Data. On WikiTree's Add Person page, Set Fields from Person Data then fills in:
- first, middle, and last names, including the current last name for married women
- gender
- birth and death dates and places ("about", "before", and "after" carry over)
- parents and spouses, used for Sourcer's birth and marriage lines
- a "See also" FamilySearch link, when the GEDCOM has a FamilySearch ID

- the GEDCOM sources. Set Fields from Person Data puts them in the Sources box on the Add page
  (this needs Sourcer's "include all citations" option for Add Person, which is on by default)

The biography is not carried over. Paste it from the GEDCOM Desk panel if you want it.

Why Sourcer needs a change
Sourcer only reads pages it has a site for. Since the headstone tool was added (Sourcer 3.4.8.3),
the WikiTree site covers www.wikitree.com and staging.wikitree.com only, and each app on
apps.wikitree.com gets its own site, like wtahdstn for the headstone tool. GEDCOM Desk needs
its own site in the same way: wtagedcom, matching
*://apps.wikitree.com/apps/*/gedcom-desk/*

The change
This is pull request #574 on RobPavey/wikitree-sourcer, from the gedcom-desk-site branch of
robinson27225/wikitree-sourcer, into Sourcer's develop branch. gedcom-desk-site.patch is the same
commit. It applies cleanly to develop. It adds extension/site/wtagedcom/, registers it, adds the match to the four manifests,
adds the FamilySearch "See also" link, lets a simple site hand its sources to Save
Person Data (a small change to base/browser/popup/popup_simple_base.mjs), names the GEDCOM person
in the change explanation ("... from GEDCOM Desk profile #I55"), and adds unit tests (unit_tests/wtagedcom). The tests pass:
node scripts/run_test.js wtagedcom
The wtahdstn and wikitree tests still pass too.

Trying it before it is in Sourcer
Use the "wikitree-sourcer-gedcom-desk" folder from the second zip:
1. In Chrome, open chrome://extensions and turn on Developer mode.
2. Turn off the WikiTree Sourcer you installed from the store, so only one copy runs.
3. Click Load unpacked and pick the "extension" folder inside wikitree-sourcer-gedcom-desk.
4. Open GEDCOM Desk on the apps server, load the two files, and pick a person.
5. Click the Sourcer icon and choose Save Person Data.
6. Open the Add page on WikiTree (for example Add Child from the parent's profile), click Sourcer,
   and choose Set Fields from Person Data.
When you are done, remove the unpacked copy and turn the store version back on.
