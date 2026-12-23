# Changelog

The current version is in the page footer. To release: change VERSION and RELEASED in js/config.js and add an entry here.

## 2.6.2 (not yet released)
- The test copy can use the development site's password (WT-2860). The browser adds it to searches, if you have opened dev-www.wikitree.com in that browser first. The password is never typed into GEDCOM Desk, and isn't in its files.
- When the test copy can't reach the development site, the message says to open that site first. The yellow note has a link to it.
- Copies that use the real WikiTree work as before, and the number of requests hasn't changed.

## 2.6.1 (not yet released)
- **Private profiles stay out of work lists.** A CC7 file made while signed in can include private profiles. Until now, a work list could carry their WikiTree IDs, and their names in the Notes column.
  - Notes no longer have names or IDs from the CC7 file.
  - Before a list is sent, GEDCOM Desk asks the WikiTree API, without a sign-in, which profiles are public. That is one request for up to 100 profiles, with a click for each further 100. If the check fails, nothing is sent.
  - A possible match with a profile that isn't public is left out of the list. For someone who needs a profile, "From profile" uses the closest relative who is public. The page says how many were left out.
  - If the CC7 file is for someone else's profile that isn't public, that ID is left out of the tab name and the Index tab.
  - A new WikiTree ID typed in a work list is checked before it is saved (one request).
- Lists made before this version are not changed.
- The sheet's script hasn't changed, so it doesn't need updating.
- When the test copy can't reach WikiTree's development site, the message now says so.

## 2.6.0 (not yet released)
- After signing in, the app reads your member level, Honor Code, and Pre-1700 and Pre-1500 certifications from the WikiTree API's new getUserInfo (WT-2860). Adding people now works for real accounts, not only with the "Try as" test menu. These details are never stored.
- If WikiTree doesn't send your member level, you stay signed in and can search and review. Adding stays off, and the page says why.
- The Honor Code is shown but doesn't change what you can do yet.
- **The test copy uses WikiTree's development site.** In the gedcom-desk-2 folder, searches, sign-in, profile links, and the add-person form go to dev-www.wikitree.com, and a yellow note says so. Every other folder uses the real WikiTree. The setting is TEST_SITE in js/config.js.
- Matches, sign-ins, and done marks from the development site are kept apart from the real ones. Progress files say which site they came from and only load in a copy that uses the same one.
- The number of requests hasn't changed: getUserInfo takes the place of reading your own profile.

## 2.5.2 (not yet released)
- When the GEDCOM has no birth place and a source you added gives the baptism place, such as "baptized March 28, 1612, Beelsby, Lincolnshire", the draft uses that as the birth place, labeled as the baptism place. The card has a box to check, change, or clear it, or to type one.
- When the baptism in that source has the same date as the GEDCOM's birth date, the draft says "was baptized" instead of "was born", and marks the birth date as "before this date".

## 2.5.1 (not yet released)
- People born after 1940 can be searched. WikiTree's search refuses birth dates after 1940, so their death date is sent instead, or only the name when the GEDCOM has no death date. The card says so. People born after 1940 with no recorded death are still never shown or searched.
- When WikiTree refuses one search, the message shows WikiTree's reason only, and the other people in that click are still searched.
- "Open WikiTree's own search" now includes the birth and death years.
- The number of requests hasn't changed.

## 2.5.0 (not yet released)
- **Results that can't be shown now hold a person at "To review".** When a search finds private profiles, people who may be living, or more than the 50 loaded, the card says so and asks you to check WikiTree's own search. Before, the person could show as "No match" and be offered for adding. Possibly living results don't hold back someone who lived too long ago to be one of them. People searched in earlier versions can move back to "To review".
- Reads GEDCOM 7 files, including the zipped kind (.gdz). The zip is unpacked in the browser. In GEDCOM 7 and 5.5.1, Julian dates are read, and dates in the Hebrew or French Republican calendars are shown as written and not used for matching.
- When the GEDCOM has no birth place, the baptism place is used and labeled "(baptism place)" (WT-264).
- When the GEDCOM has a person's WikiTree ID, Compare looks it up and matches it if the name, sex, and dates agree. If they don't agree, the profile goes to review. Shared work uses the ID too, and never lists that person as needing a profile (WT-2473).
- Export progress and Load progress in Compare. The file holds match decisions, sources typed in, and death dates added. It works with the same GEDCOM in another browser. Loading never replaces a match you already made.
- While you are signed in, searches include private profiles you can see. Decisions about those profiles are never saved or exported, so they are lost when the page closes or you sign out.
- Shared work's WikiTree search no longer shows people who may be living, and says how many were left out.
- A clearer outline for keyboard users, darker links on yellow boxes, and corrected help beside the Add button.
- Requests: one more for each search click when anyone in it has a WikiTree ID in the GEDCOM. Everything else is unchanged. The sheet's script didn't change.

## 2.4.0 (not yet released)
- Add a source to the draft's text. Type or paste it on the person's card, above the Add button. It is listed under == Sources == and can be removed. Sources are kept in this browser with the person's other decisions.
- Added sources count in the same tests as the GEDCOM's own. {{Unsourced}} comes off once there is a source. For pre-1700 people, {{Unsourced}} and the "Pre-1700: source needed" flag in Compare come off only for a source that isn't a family tree. Shared work still looks at the GEDCOM's sources only.

## 2.3.1 (not yet released)
- {{Unsourced}} also goes on every pre-1700 person without a reliable source, including people whose only sources are family trees. This is the same test as the "Pre-1700: source needed" flag.

## 2.3.0 (not yet released)
- The draft starts with {{Unsourced}} when the GEDCOM has no source for the person, directly above == Biography ==. It names the country or state from the birth place, and from the death place if different, such as {{Unsourced|England|Pennsylvania}}.
- The draft has one text with its headings, for the form's Advanced Option. Add also puts it in the address, so the WikiTree Browser Extension can fill in the text box. Very long texts still need copying.
- For testing: a checkbox under Add sends nothing the Browser Extension can use, to show what WikiTree fills in by itself. It never shows in the live folder.

## 2.2.0 (not yet released)
- Add now sends the person in a format WikiTree's form already has code to read (GEDCOM X), as described by WikiTree's Brian Casey on 2026-12-22. It sends names, sex, and birth and death dates and places. Not yet tested on WikiTree.
- The biography, sources, marriage, and whether a date is uncertain are not sent that way, because no format for them is confirmed. Copy them from the draft. The WikiTree Browser Extension can still fill in sources and uncertain dates.

## 2.1.2 (not yet released)
- Add works with the WikiTree Browser Extension. With its "Replace Add/Remove/Replace links with Add, Remove, Connect links" option on, Add goes straight to "Enter basic data". Its preview version (2.21.6.1 on 2026-12-22, not yet the standard version) also fills in names, dates, places, sex, and sources. The biography and marriage still need copying from the draft.
- The card explains which extension options to turn on.
- WikiTree Sourcer can read the relationship from the page again. In 2.1.0 and 2.1.1 the extra text at the end of the address got in its way.

## 2.1.1 (not yet released)
- "Ready to create" now means the person can be added through a matched relative. Others say why not: "Reviewed, no relative matched", "Reviewed, no dates", or "Reviewed, needs certification". There is a "No relative matched" tab.
- Add without a relative opens WikiTree's own page for a new person, so a family with nobody on WikiTree can be started. When someone further out in the GEDCOM is matched, the card names them and who to add first, so the family stays connected.
- A parent with no sex in the GEDCOM can be added as a father or a mother.
- Dates written like "~1915" go into the draft as 1915, uncertain. They were left out before.
- WikiTree's form opens empty for now (tested 2026-12-22), so the card says to copy from the draft, and the draft opens when Add is clicked.

## 2.1.0 (not yet released)
- Add people from Compare with WikiTree. The Add button opens WikiTree's add-person form in a new tab with a draft: names, dates, places, sex, marriage (for a spouse), biography, sources, and an explanation. GEDCOM Desk never sends the form's save instruction. The member reviews and saves. One request for each click.
- Nobody can be added until the possible matches for them and their close family (parents, siblings, spouses, children) are reviewed. The card lists who is still to review and can search for them. New "Ready to create" tab and chip.
- Sign in with WikiTree. Adding depends on member level and certification: Guest Members can only review, pre-1700 people need Pre-1700 Certification, and pre-1500 people need Pre-1500 Certification. When WikiTree doesn't give the level or certification, adding is off.
- After saving on WikiTree, type the new WikiTree ID to match the person to it. Their relatives can then be added too.
- **Waiting on WikiTree:** whether Special:EditFamily accepts a draft from another site, and what the API will call member level and certification. The assumed names are in RV.draft and RV.MEMBER_FIELDS in js/review.js.
- Two settings in js/config.js: ADD_PRE1700 turns adding pre-1700 people on or off, and TEST_LEVELS shows a menu for trying each member level. Set TEST_LEVELS to false before release.

## 2.0.3 (not yet released)
- A "Pre-1500" badge, in both modes, for anyone born before 1500 (or who died before 1500, with no birth year). WikiTree lets only members with Pre-1500 Certification add or edit these profiles. There is a Pre-1500 tab, a note on the person's card with a link to Help:Pre-1500_Profiles, and a line in the Notes column of a new work list. The badge doesn't depend on sources, and it stays after a match, because editing needs certification too.
- A pre-1500 person with no reliable source shows "Pre-1500" and "Source needed" side by side.
- In Compare with WikiTree, years before 1000 are sent to WikiTree with four digits.

## 2.0.2 (not yet released)
- Compare with WikiTree skips notes typed into a surname when it searches and compares, so "Duggleby BAPT LITTLE DRIFFIELD" is searched as Duggleby. It looks for BAPT, CHR, BORN, DIED, BUR, MARR, and their longer forms, after the first word of the surname. The name is still shown as it is in the GEDCOM, and the card says which surname is searched.
- Anyone searched before with a note in the surname goes back to be searched again. Accepted and rejected matches are kept.

## 2.0.1 (not yet released)
- Compare with WikiTree flags pre-1700 people whose GEDCOM has no reliable source, by the same rule as Shared work: a "Pre-1700: source needed" chip in the list, a tab, and a warning on their card with a link to Help:Reliable_Sources. The flag goes away once the person is matched to a profile.

## 2.0.0 (not yet released)
- Two modes, with buttons at the top. **Compare with WikiTree** is new and opens first. **Shared work** is everything 1.7.1 did: the CC7 comparison, work lists, claiming, and the shared sheet. A GEDCOM loaded in one mode is there in the other, and the page remembers the last mode used.
- Compare with WikiTree needs only a GEDCOM. A click searches WikiTree for the next 10 people, one request each. The number is SEARCH_BATCH in js/config.js.
- Each possible match is shown beside the person's family in the GEDCOM, with its sources (or "no sources" or "unsourced"), parents, spouses, children, and siblings, and what agrees with the GEDCOM. Opening a person with possible matches makes up to 3 requests.
- Same person and Not the same person record the decision, and the card stays open. Every decision can be undone.
- Unlikely matches are collapsed, with the reason, and can be rejected together. The rules are from Suggested Matches Filters in the WikiTree Browser Extension, by Ian Beacall (MIT License), plus GEDCOM Desk's own for "about" dates, death dates, and gender. Family that agrees outweighs a different surname, place, or missing birthplace.
- Accepting a match suggests its parents, spouses, siblings, and children on WikiTree as possible matches for the same relatives in the GEDCOM, without a search.
- Tabs for To review, Not searched, Matched, No match, and Everyone.
- Decisions are saved in this browser as WikiTree IDs only, for that GEDCOM file name. They aren't used if the person's name or birth date in the file has changed.
- Private results are counted and mentioned. People on WikiTree who may be living are counted but not shown, by the same 100-year rule.
- Work lists are only looked up when Shared work is opened.
- Tests in tests/, run with "node --test". They need no libraries and aren't uploaded.

## 1.7.1 (not yet released)
- Sort by more than one column, in the GEDCOM list and in work lists. Click a header to add it to the sort, for example Died and then Status. A second click reverses that column, and a third takes it off. Small numbers on the headers show the order, and a line above the table says what it is sorted by, with a Clear sorting button.
- A filter box under each column header keeps only the rows whose text in that column contains what is typed. In Born, Died, and Degrees, a number with <, >, <=, >=, or = compares the year or degree, for example <1700 or <=6. Column filters work together with the tabs and the search box.

## 1.7.0 (not yet released)
- Pre-1700 people (born before 1700, or died before 1700 with no birth year) are flagged when the GEDCOM gives them no reliable source: either no source at all, so the GEDCOM is the only one, or only family trees and collections built from them (Ancestry trees, FamilySearch Tree, Geni, MyHeritage, the IGI, and the others listed on Help:Reliable_Sources). They get a "Pre-1700: source needed" chip, a tab of their own, a warning on their card with a link to Help:Reliable_Sources, and a line in the Notes column of a new work list.
- From a review with the wikitree-developer checklist:
  - Relatives who may be living are named only as "Living" plus surname, with no marriage date or place, in what Sourcer saves, in a new work list, and in the "Add from" list.
  - People exported with the name "Living" or "Private" count as may be living.
  - Matching is much faster on big files: each person is only compared with CC7 profiles whose surname is spelled alike, and name comparisons are worked out once.
  - Three-digit years (such as 850) are read, and "FROM 1850 TO 1860" reads as "from 1850 to 1860".
  - "Grandmaison" no longer counts as the GRanDMA family tree.
  - The sheet's script turns any value that starts with =, +, -, or @ into plain text, headers and counts included. The script needs updating (see SETUP.txt).
  - Done marks are read once per screen instead of once per person.
  - Screen readers no longer read the whole card each time a person is picked, and grey text on done rows is darker.

## 1.6.4 (not yet released)
- An "Add child of Budd-1261" (or father, mother, spouse, sibling) button next to each relative on WikiTree, in file mode and in work lists. Like the Headstone Photo Tool's Add person button, it opens WikiTree's Add page (Special:EditFamily) for that relative in a new tab, ready for WikiTree Sourcer's Set Fields from Person Data. It makes one WikiTree API request (getProfile, appId GEDCOMDesk) to get the relative's profile number.
- The "may be living" warning now says 100 years, to match the rule.

## 1.6.3 (not yet released)
- Search WikiTree now sends the first name, surname, gender, and full birth and death dates (5 years either way), in list mode too, where it used to send only the name. Results with a birth or death year more than 5 years off are left out, and the rest are sorted by how close the dates are and whether the birth and death places share words. A note says how many were left out.

## 1.6.2 (not yet released)
- Under the note about people not shown, a search finds a hidden person by name, and "Add death date" (with an optional place) brings them back into the list. The date is saved on this computer only, for that GEDCOM file, and the card says so with a "Remove it" button.

## 1.6.1 (not yet released)
- People who may be living are no longer shown anywhere: not in the list, the counts, a new work list, or the spreadsheet. That means no death or burial recorded and born in the last 100 years, or, with no birth year, a close relative born in the last 100 years. A matched CC7 profile born in the last 100 years with no death date counts too.
- A note says how many people were left out, with a link to WikiTree's Help:Living_People page. Work lists made earlier hide their "May be living" rows the same way.

## 1.6.0 (not yet released)
- Delete this work list: a button on an open work list removes its tab and its line on the Index tab, after you confirm. The sheet's version history can still bring it back. The sheet's script needs updating (see SETUP.txt).
- Check WikiTree, on each person's card: search WikiTree by name (and the full birth or death date, when the GEDCOM has one), or check one WikiTree ID. Each press is one request to the WikiTree API, with appId GEDCOMDesk. "Use this ID" puts a result in the New WikiTree ID box. It works on the Apps server only, because the WikiTree API answers pages there.

## 1.5.1 (not yet released)
- Given names spelled another way now count as the same name when matching (Katherina and Katharina, Ada and Adda).
- A third pass looks at family: when a relative is already matched, a CC7 profile one degree either side of that relative, with a close name and dates that don't clash, is offered as a possible match (Henry Budd and Heinrich Budde, John Christopher Boushon and Jean Christophe Aubuchon).
- Every possible match now says why it was offered.

## 1.5.0 (not yet released)
- Possible matches now also come from dates and relationships, not only names. When a GEDCOM person's name doesn't match anyone in the CC7, GEDCOM Desk looks for a CC7 profile with the same full birth or death date, or close birth and death years, that fits next to a relative who is already matched (for example the spouse of Hoover-3969). It shows these as possible matches only, with the reason, such as "The name is spelled differently on WikiTree (Moise Bernard Grenier), but the birth date matches, and it fits as spouse of Whaley-381."
- The reason is on the person's card and in the Notes column of a new work list.

## 1.4.2 (not yet released)
- A work list made before 1.4.0 has no degrees. It no longer shows an empty Degrees column, and it says how to get a list with degrees.

## 1.4.1 (not yet released)
- When the CC7's focus person is living and left out of the CC7 file, GEDCOM Desk finds them from the file name (CC7_Bentschneider-5_...) and still works out degrees from the CC7's Degree column.

## 1.4.0 (not yet released)
- Filter by distance: "Show people within N degrees of this WikiTree profile". It starts on the CC7's own focus person, and any profile matched in the GEDCOM can be used instead.
- Degrees count parent, child, sibling, and spouse steps, like WikiTree. From the CC7 focus, people already on WikiTree start at their CC7 degree, so each person's number is the degree they would have once added.
- A sortable Degrees column, and the degree on each person's card.
- Make work list sends only the people inside the distance filter, with a Degrees column. An open work list can be filtered by degrees too.

## 1.3.2 (not yet released)
- The text boxes on a person's card open tall enough to read, and you can drag their corner to make them taller.
- The card no longer stays fixed beside the list, since that squeezed the text boxes. Clicking a name still brings the card into view.
- A Claim button on the card when you load the files yourself, too. Those claims are kept in this browser; claims in an open work list go to the sheet.
- Every button on the card now looks like a button.

## 1.3.1 (not yet released)
- An open work list sorts by Name, Born, Died, Add from, and Work status. Click a column heading; click again to reverse it, and a third time to clear it.
- The list shows which profile to add from.
- Clicking a name brings that person's card into view, and on wide screens the card stays in place as you scroll the list.

## 1.3.0 (not yet released)
- Click a work list at the top of the first screen to open it inside GEDCOM Desk. No files needed.
- In an open list, pick a person to Claim them, Mark as done with their new WikiTree ID, Skip them, or Release or Reopen them. Each change is saved to the sheet, so the whole team sees it.
- Lists open on Open people first, with tabs for Claimed, Done, Skipped, and Everyone, and a search box.
- New work lists carry a Sourcer data column, so WikiTree Sourcer's Save Person Data works on people in an open list. Lists made before 1.3.0 still open, but Sourcer can't read them.
- A list's address ends in #list= and its name, so it can be bookmarked or shared with the team.
- The Sourcer box now says Sourcer brings a biography and the sources too, and that Sourcer support for GEDCOM Desk isn't available yet.
- Needs the new Code.gs in the sheet (see SETUP.txt).

## 1.2.2 (not yet released)
- Work list links open that list's own tab in the sheet, even when Google asks which account to use first.

## 1.2.1 (not yet released)
- Work lists already on the desk show at the top of the first screen, before any files are loaded.

## 1.2.0 (not yet released)
- Mark a person as done in the detail panel, with their new WikiTree ID if you have it. Done people show a green Done chip, move to a Done tab, and leave Needs profile. The marks are kept in this browser.
- Work lists sent to the sheet show done people as Created, with their WikiTree ID.
- Save Person Data now carries the GEDCOM sources, so Set Fields from Person Data puts them in the Sources box on WikiTree.
- Places drop the empty commas some GEDCOMs add ("Hamburg,,,,," becomes "Hamburg"), and surnames in capitals become normal case (BENTSCHNEIDER becomes Bentschneider).

## 1.1.0 (not yet released, folded into 1.2.0)
- WikiTree Sourcer can read the person open in the detail panel and offer Save Person Data. It needs the GEDCOM Desk site in Sourcer (see sourcer-support/README.txt).
- Baptism and burial dates go to Sourcer as "before" dates, since they stand in for birth and death.

## 1.0.0 (15 December 2026)
- First version on the Apps server. Load a CC7 CSV and a GEDCOM, see who needs a WikiTree profile, and send the work list to a new tab in the GEDCOM Desk sheet.
- WikiTree Developers Style Guide colors and fonts (Roboto, Roboto Mono for numbers), Bootstrap 5.3, and the same header and footer as the Challenge Kit and Marathon Kit.
