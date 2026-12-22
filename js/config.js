/* GEDCOM Desk settings.
   DESK_URL is the Web app address from the GEDCOM Desk sheet's Apps Script deployment.
   SHEET_URL is the GEDCOM Desk Google Sheet.
   SEARCH_BATCH is how many people one click searches WikiTree for in Compare with WikiTree. Each
   person is one request and up to 50 results, so keep it under 20 (WikiTree's rules ask for pages of
   results, with a click each, when it could be 1,000 or more).
   ADD_PRE1700: true lets members with the right certification add pre-1700 people. Help:Pre-1500_Profiles
   says GEDCOMpare can't create them even with certification, so set it to false if the WikiTree Tech Team
   wants the same here.
   TEST_LEVELS: true shows a "Try as" menu for testing each member level. It never shows in the live
   folder (/gedcom-desk/). Set it to false before release.
   VERSION and RELEASED show in the page footer. */
window.DESK_CONFIG = {
  VERSION: "2.5.1",
  RELEASED: "Not yet released",
  SEARCH_BATCH: 10,
  ADD_PRE1700: true,
  TEST_LEVELS: true,
  DESK_URL: "https://script.google.com/macros/s/AKfycbwdtOUC9AcxET-WMDSMK2bHPmSbV_kn-7rAuLLKLW38nMuxcjAQQQqXo50uvoDgRgWFgw/exec",
  SHEET_URL: "https://docs.google.com/spreadsheets/d/1HqFZr9gQ6Mj8L_EQh80v14pDGMwCnJqu27wpwDch438/edit"
};
