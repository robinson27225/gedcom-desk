/* Likely and unlikely matches: rules from the WikiTree Browser Extension's Suggested Matches Filters,
   by Ian Beacall (Beacall-6). Copied on 22 December 2026 from
   https://github.com/wikitree/wikitree-browser-extension (development, 463d2fd):
   match_likelihood.js, match_places.js, and the parts of match_locations.js, match_location_data.js,
   and countries.js that they use. Only the module wrapping was changed, so fixes there can be copied here.
   GEDCOM Desk's own rules are in review.js.

   MIT License

   Copyright (c) 2022 WikiTree and other contributors

   Permission is hereby granted, free of charge, to any person obtaining a copy
   of this software and associated documentation files (the "Software"), to deal
   in the Software without restriction, including without limitation the rights
   to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
   copies of the Software, and to permit persons to whom the Software is
   furnished to do so, subject to the following conditions:

   The above copyright notice and this permission notice shall be included in all
   copies or substantial portions of the Software.

   THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
   IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
   FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
   AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
   LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
   OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
   SOFTWARE.
*/
var WBE = (function () {
  "use strict";

  /* ---------- match_location_data.js and countries.js ---------- */
  const MODERN_COUNTRY_NAMES = [
    "Afghanistan", "Albania", "Algeria", "Andorra", "Angola", "Antigua and Barbuda", "Argentina", "Armenia",
    "Australia", "Austria", "Azerbaijan", "Bahamas", "Bahrain", "Bangladesh", "Barbados", "Belarus", "Belgium",
    "Belize", "Benin", "Bhutan", "Bolivia", "Bosnia and Herzegovina", "Botswana", "Brazil", "Brunei", "Bulgaria",
    "Burkina Faso", "Burundi", "Cabo Verde", "Cambodia", "Cameroon", "Canada", "Central African Republic", "Chad",
    "Chile", "China", "Colombia", "Comoros", "Costa Rica", "Cote d'Ivoire", "Croatia", "Cuba", "Cyprus",
    "Czech Republic", "Democratic Republic of the Congo", "Denmark", "Djibouti", "Dominica", "Dominican Republic",
    "Ecuador", "Egypt", "El Salvador", "Equatorial Guinea", "Eritrea", "Estonia", "Eswatini", "Ethiopia", "Fiji",
    "Finland", "France", "Gabon", "Gambia", "Georgia", "Germany", "Ghana", "Greece", "Grenada", "Guatemala",
    "Guinea", "Guinea-Bissau", "Guyana", "Haiti", "Honduras", "Hungary", "Iceland", "India", "Indonesia", "Iran",
    "Iraq", "Ireland", "Israel", "Italy", "Jamaica", "Japan", "Jordan", "Kazakhstan", "Kenya", "Kiribati", "Kosovo",
    "Kuwait", "Kyrgyzstan", "Laos", "Latvia", "Lebanon", "Lesotho", "Liberia", "Libya", "Liechtenstein",
    "Lithuania", "Luxembourg", "Madagascar", "Malawi", "Malaysia", "Maldives", "Mali", "Malta", "Marshall Islands",
    "Mauritania", "Mauritius", "Mexico", "Micronesia", "Moldova", "Monaco", "Mongolia", "Montenegro", "Morocco",
    "Mozambique", "Myanmar", "Namibia", "Nauru", "Nepal", "Netherlands", "New Zealand", "Nicaragua", "Niger",
    "Nigeria", "North Korea", "North Macedonia", "Norway", "Oman", "Pakistan", "Palau", "Palestine", "Panama",
    "Papua New Guinea", "Paraguay", "Peru", "Philippines", "Poland", "Portugal", "Qatar", "Republic of the Congo",
    "Romania", "Russia", "Rwanda", "Saint Kitts and Nevis", "Saint Lucia", "Saint Vincent and the Grenadines",
    "Samoa", "San Marino", "Sao Tome and Principe", "Saudi Arabia", "Senegal", "Serbia", "Seychelles",
    "Sierra Leone", "Singapore", "Slovakia", "Slovenia", "Solomon Islands", "Somalia", "South Africa",
    "South Korea", "South Sudan", "Spain", "Sri Lanka", "Sudan", "Suriname", "Sweden", "Switzerland", "Syria",
    "Taiwan", "Tajikistan", "Tanzania", "Thailand", "Timor-Leste", "Togo", "Tonga", "Trinidad and Tobago",
    "Tunisia", "Turkey", "Turkmenistan", "Tuvalu", "Uganda", "Ukraine", "United Arab Emirates", "United Kingdom",
    "United States", "Uruguay", "Uzbekistan", "Vanuatu", "Vatican City", "Venezuela", "Vietnam", "Yemen", "Zambia",
    "Zimbabwe"
  ];
  const ALIASES = {
    "usa": "United States", "us": "United States", "u s a": "United States", "u s": "United States",
    "estados unidos": "United States", "etats unis": "United States", "vereinigte staaten": "United States",
    "united states of america": "United States", "united states": "United States",
    "american samoa": "United States", "as": "United States", "commonwealth of puerto rico": "United States",
    "commonwealth of the northern mariana islands": "United States", "guam": "United States", "gu": "United States",
    "northern mariana islands": "United States", "puerto rico": "United States", "pr": "United States",
    "u s virgin islands": "United States", "us virgin islands": "United States",
    "united states virgin islands": "United States", "virgin islands of the united states": "United States",
    "vi": "United States", "mp": "United States", "u s minor outlying islands": "United States",
    "us minor outlying islands": "United States", "uk": "United Kingdom", "u k": "United Kingdom",
    "great britain": "United Kingdom", "grossbritannien": "United Kingdom", "reino unido": "United Kingdom",
    "royaume uni": "United Kingdom", "united kingdom": "United Kingdom", "england": "United Kingdom",
    "scotland": "United Kingdom", "wales": "United Kingdom", "ireland": "Ireland", "eire": "Ireland",
    "irlanda": "Ireland", "irlande": "Ireland", "northern ireland": "Ireland", "belgium": "Belgium",
    "belgique": "Belgium", "belgien": "Belgium", "belgie": "Belgium", "belgi": "Belgium", "bulgaria": "Bulgaria",
    "austria": "Austria", "oesterreich": "Austria", "osterreich": "Austria", "argentina": "Argentina",
    "australia": "Australia", "australie": "Australia", "commonwealth of australia": "Australia",
    "bahamas": "Bahamas", "commonwealth of the bahamas": "Bahamas", "brazil": "Brazil", "brasil": "Brazil",
    "canada": "Canada", "kanada": "Canada", "province de quebec": "Canada", "province du quebec": "Canada",
    "province of quebec": "Canada", "colombia": "Colombia", "croatia": "Croatia", "hrvatska": "Croatia",
    "czech republic": "Czech Republic", "czechia": "Czech Republic", "cesko": "Czech Republic",
    "ceska republika": "Czech Republic", "denmark": "Denmark", "danmark": "Denmark", "deutscher bund": "Germany",
    "deutsches kaiserreich": "Germany", "deutschland": "Germany", "deutsches reich": "Germany",
    "germany": "Germany", "allemagne": "Germany", "alemania": "Germany", "alemanha": "Germany",
    "germania": "Germany", "german confederation": "Germany", "german empire": "Germany", "espana": "Spain",
    "espagne": "Spain", "spain": "Spain", "france": "France", "francia": "France", "frankreich": "France",
    "heiliges romisches reich": "Germany", "heiliges romisches reich deutscher nation": "Germany",
    "holy roman empire": "Germany", "hungary": "Hungary", "italy": "Italy", "italia": "Italy",
    "ivory coast": "Cote d'Ivoire", "luxemburg": "Luxembourg", "madarsko": "Hungary",
    "macedonia": "North Macedonia", "magyarorszag": "Hungary", "mexico": "Mexico", "mexique": "Mexico",
    "netherlands": "Netherlands", "holland": "Netherlands", "niederlande": "Netherlands",
    "nederland": "Netherlands", "koninkrijk der nederlanden": "Netherlands",
    "republiek der zeven verenigde nederlanden": "Netherlands", "new zealand": "New Zealand",
    "new zealand colony": "New Zealand", "aotearoa": "New Zealand", "aotearoa new zealand": "New Zealand",
    "neuseeland": "New Zealand", "nouvelle zelande": "New Zealand", "nuova zelanda": "New Zealand",
    "nueva zelanda": "New Zealand", "nya zeeland": "New Zealand", "norway": "Norway", "noreg": "Norway",
    "norge": "Norway", "north german confederation": "Germany", "poland": "Poland", "polen": "Poland",
    "polska": "Poland", "portugal": "Portugal", "preussen": "Germany", "prussia": "Germany", "russia": "Russia",
    "rossiya": "Russia", "slovensko": "Slovakia", "south africa": "South Africa", "afrique du sud": "South Africa",
    "kaapkolonie": "South Africa", "unie van suid afrika": "South Africa", "de caep de goede hoop": "South Africa",
    "cape of good hope": "South Africa", "suid afrika": "South Africa", "zuid afrika": "South Africa",
    "schweiz": "Switzerland", "suiza": "Switzerland", "suisse": "Switzerland", "svizzera": "Switzerland",
    "suomi": "Finland", "finland": "Finland", "sweden": "Sweden", "suede": "Sweden", "sverige": "Sweden",
    "swaziland": "Eswatini", "switzerland": "Switzerland", "east timor": "Timor-Leste",
    "free state of prussia": "Germany", "kingdom of prussia": "Germany", "burma": "Myanmar",
    "cape verde": "Cabo Verde", "yugoslavia": "Yugoslavia", "jugoslavija": "Yugoslavia", "jugoslawien": "Yugoslavia"
  };
  const AUSTRALIA_REGIONS = new Set([
    "australia", "australian capital territory", "colony of new south wales", "colony of queensland",
    "colony of south australia", "colony of tasmania", "colony of victoria", "colony of western australia",
    "new south wales", "northern territory", "queensland", "south australia", "tasmania", "van diemen s land",
    "van diemens land", "victoria", "western australia"
  ]);
  const AUSTRALIA_REGION_LABELS = {
    "new south wales": "New South Wales", "queensland": "Queensland", "south australia": "South Australia",
    "tasmania": "Tasmania", "victoria": "Victoria", "western australia": "Western Australia",
    "northern territory": "Northern Territory", "australian capital territory": "Australian Capital Territory",
    "colony of new south wales": "New South Wales", "colony of queensland": "Queensland",
    "colony of south australia": "South Australia", "colony of tasmania": "Tasmania",
    "colony of victoria": "Victoria", "colony of western australia": "Western Australia",
    "van diemens land": "Tasmania", "van diemen s land": "Tasmania"
  };
  const CANADA_REGIONS = new Set([
    "acadia", "acadie", "alberta", "british columbia", "canada", "canada east", "canada west", "dominion of canada",
    "lower canada", "manitoba", "new brunswick", "new france", "newfoundland", "newfoundland and labrador",
    "nouvelle france", "nova scotia", "nunavut", "ontario", "prince edward island", "province of canada", "quebec",
    "saskatchewan", "upper canada", "yukon"
  ]);
  const CANADA_REGION_LABELS = {
    "alberta": "Alberta", "british columbia": "British Columbia", "manitoba": "Manitoba",
    "new brunswick": "New Brunswick", "newfoundland": "Newfoundland and Labrador",
    "newfoundland and labrador": "Newfoundland and Labrador", "nova scotia": "Nova Scotia", "nunavut": "Nunavut",
    "ontario": "Ontario", "prince edward island": "Prince Edward Island", "quebec": "Quebec",
    "saskatchewan": "Saskatchewan", "yukon": "Yukon", "new france": "Quebec", "nouvelle france": "Quebec",
    "lower canada": "Quebec", "upper canada": "Ontario", "canada east": "Quebec", "canada west": "Ontario",
    "acadie": "Nova Scotia", "acadia": "Nova Scotia"
  };
  const SOUTH_AFRICA_REGIONS = new Set([
    "cape colony", "cape province", "natal colony", "orange free state", "orange river colony", "south africa",
    "south african republic", "transvaal", "zuid afrikaansche republek", "zuid afrikaansche republiek",
    "zuid afrikaansche republik", "zuid afrikaansche republyek"
  ]);
  const US_STATE_ABBREVIATION_TO_NAME = {
    "ala": "Alabama", "ariz": "Arizona", "ark": "Arkansas", "calif": "California", "colo": "Colorado",
    "conn": "Connecticut", "del": "Delaware", "fla": "Florida", "ill": "Illinois", "ind": "Indiana",
    "kans": "Kansas", "mass": "Massachusetts", "mich": "Michigan", "minn": "Minnesota", "miss": "Mississippi",
    "mont": "Montana", "neb": "Nebraska", "nev": "Nevada", "okla": "Oklahoma", "ore": "Oregon",
    "penn": "Pennsylvania", "penna": "Pennsylvania", "tenn": "Tennessee", "tex": "Texas", "wash": "Washington",
    "wis": "Wisconsin", "wisc": "Wisconsin", "w va": "West Virginia", "wva": "West Virginia", "wyo": "Wyoming"
  };
  const US_STATE_ALIAS_TO_NAME = {
    "mass": "Massachusetts", "massachusetts bay": "Massachusetts", "massachusetts bay colony": "Massachusetts",
    "colony of massachusetts bay": "Massachusetts", "massachusetts colony": "Massachusetts",
    "province of massachusetts": "Massachusetts", "province of massachusetts bay": "Massachusetts",
    "province of the massachusetts bay": "Massachusetts", "province of m bay": "Massachusetts",
    "province of m bay colony": "Massachusetts", "m bay colony": "Massachusetts", "m b colony": "Massachusetts",
    "connecticut colony": "Connecticut", "colony of connecticut": "Connecticut", "new haven colony": "Connecticut",
    "rhode island and providence plantations": "Rhode Island",
    "colony of rhode island and providence plantations": "Rhode Island", "providence plantations": "Rhode Island",
    "district of maine": "Maine", "maine district": "Maine", "east jersey": "New Jersey",
    "west jersey": "New Jersey", "republic of texas": "Texas", "vermont republic": "Vermont",
    "east florida": "Florida", "west florida": "Florida", "plymouth colony": "Massachusetts"
  };
  const US_STATE_CODE_TO_NAME = {
    "AL": "Alabama", "AK": "Alaska", "AZ": "Arizona", "AR": "Arkansas", "CA": "California", "CO": "Colorado",
    "CT": "Connecticut", "DE": "Delaware", "FL": "Florida", "GA": "Georgia", "HI": "Hawaii", "ID": "Idaho",
    "IL": "Illinois", "IN": "Indiana", "IA": "Iowa", "KS": "Kansas", "KY": "Kentucky", "LA": "Louisiana",
    "ME": "Maine", "MD": "Maryland", "MA": "Massachusetts", "MI": "Michigan", "MN": "Minnesota",
    "MS": "Mississippi", "MO": "Missouri", "MT": "Montana", "NE": "Nebraska", "NV": "Nevada", "NH": "New Hampshire",
    "NJ": "New Jersey", "NM": "New Mexico", "NY": "New York", "NC": "North Carolina", "ND": "North Dakota",
    "OH": "Ohio", "OK": "Oklahoma", "OR": "Oregon", "PA": "Pennsylvania", "RI": "Rhode Island",
    "SC": "South Carolina", "SD": "South Dakota", "TN": "Tennessee", "TX": "Texas", "UT": "Utah", "VT": "Vermont",
    "VA": "Virginia", "WA": "Washington", "WV": "West Virginia", "WI": "Wisconsin", "WY": "Wyoming",
    "DC": "District of Columbia"
  };
  const US_STATE_NAMES = new Set([
    "alabama", "alaska", "arizona", "arkansas", "california", "colorado", "connecticut", "delaware",
    "district of columbia", "florida", "georgia", "hawaii", "idaho", "illinois", "indiana", "iowa", "kansas",
    "kentucky", "louisiana", "maine", "maryland", "massachusetts", "michigan", "minnesota", "mississippi",
    "missouri", "montana", "nebraska", "nevada", "new hampshire", "new jersey", "new mexico", "new york",
    "north carolina", "north dakota", "ohio", "oklahoma", "oregon", "pennsylvania", "rhode island",
    "south carolina", "south dakota", "tennessee", "texas", "utah", "vermont", "virginia", "washington",
    "west virginia", "wisconsin", "wyoming"
  ]);
  const US_TERRITORY_REGIONS = new Set([
    "american samoa", "commonwealth of puerto rico", "commonwealth of the northern mariana islands", "guam",
    "northern mariana islands", "puerto rico", "u s minor outlying islands", "u s virgin islands",
    "united states virgin islands", "us minor outlying islands", "us virgin islands",
    "virgin islands of the united states"
  ]);
  const HISTORICAL_US_MARKERS = new Set([
    "bay", "colony", "commonwealth", "district", "province", "republic", "state", "territory"
  ]);
  const countries = [
    ["Afghanistan","افغانستان"], ["Albania","Shqipëria"], ["Algeria","الجزائر"], ["Andorra","Andorra"],
    ["Angola","Angola"], ["Antigua and Barbuda","Antigua and Barbuda"], ["Argentina","Argentina"],
    ["Armenia","Հայաստան"], ["Australia","Australia"], ["Austria","Österreich"], ["Azerbaijan","Azərbaycan"],
    ["Bahamas","Bahamas"], ["Bahrain","البحرين"], ["Bangladesh","বাংলাদেশ"], ["Barbados","Barbados"],
    ["Belarus","Белару́сь"], ["Belgium","België"], ["Belize","Belize"], ["Benin","Bénin"], ["Bhutan","འབྲུག་ཡུལ་"],
    ["Bolivia","Bolivia"], ["Bosnia and Herzegovina","Bosna i Hercegovina"], ["Botswana","Botswana"],
    ["Brazil","Brasil"], ["Brunei","Negara Brunei Darussalam"], ["Bulgaria","България"],
    ["Burkina Faso","Burkina Faso"], ["Burundi","Burundi"], ["Cambodia","កម្ពុជា"], ["Cameroon","Cameroon"],
    ["Canada","Canada"], ["Cape Verde","Cabo Verde"], ["Central African Republic","Ködörösêse tî Bêafrîka"],
    ["Chad","Tchad"], ["Chile","Chile"], ["China","中国"], ["Colombia","Colombia"], ["Comoros","Komori"],
    ["Congo (Brazzaville)","Congo-Brazzaville"], ["Congo (Kinshasa)","République démocratique du Congo"],
    ["Costa Rica","Costa Rica"], ["Croatia","Hrvatska"], ["Cuba","Cuba"], ["Cyprus","Κύπρος"],
    ["Czech Republic","Česká republika"], ["Denmark","Danmark"], ["Djibouti","Djibouti"], ["Dominica","Dominica"],
    ["Dominican Republic","República Dominicana"], ["Ecuador","Ecuador"], ["Egypt","مصر‎"],
    ["El Salvador","El Salvador"], ["Equatorial Guinea","Guinea Ecuatorial"], ["Eritrea","ኤርትራ"],
    ["Estonia","Eesti"], ["Eswatini","Eswatini"], ["Ethiopia","ኢትዮጵያ"], ["Fiji","Fiji"], ["Finland","Suomi"],
    ["France","France"], ["Gabon","Gabon"], ["Gambia","Gambia"], ["Georgia","საქართველო"],
    ["Germany","Deutschland"], ["Ghana","Ghana"], ["Greece","Ελλάδα"], ["Grenada","Grenada"],
    ["Guatemala","Guatemala"], ["Guinea","Guinée"], ["Guinea-Bissau","Guiné-Bissau"], ["Guyana","Guyana"],
    ["Haiti","Haïti"], ["Honduras","Honduras"], ["Hungary","Magyarország"], ["Iceland","Ísland"], ["India","भारत"],
    ["Indonesia","Indonesia"], ["Iran","ایران‎"], ["Iraq","العراق‎"], ["Ireland","Éire"], ["Israel","יִשְׂרָאֵל"],
    ["Italy","Italia"], ["Jamaica","Jamaica"], ["Japan","日本"], ["Jordan","الأردن‎"], ["Kazakhstan","Қазақстан"],
    ["Kenya","Kenya"], ["Kiribati","Kiribati"], ["Kuwait","الكويت‎"], ["Kyrgyzstan","Кыргызстан"], ["Laos","ລາວ"],
    ["Latvia","Latvija"], ["Lebanon","لبنان‎"], ["Lesotho","Lesotho"], ["Liberia","Liberia"], ["Libya","ليبيا‎"],
    ["Liechtenstein","Liechtenstein"], ["Lithuania","Lietuva"], ["Luxembourg","Luxembourg"],
    ["Madagascar","Madagasikara"], ["Malawi","Malawi"], ["Malaysia","Malaysia"],
    ["Maldives","ދިވެހިރާއްޖޭގެ ޖުމްހޫރިއްޔާ"], ["Mali","Mali"], ["Malta","Malta"],
    ["Marshall Islands","Aelōn̄ in M̧ajeļ"], ["Mauritania","موريتانيا‎"], ["Mauritius","Maurice"],
    ["Mexico","México"], ["Micronesia","Micronesia"], ["Moldova","Moldova"], ["Monaco","Monaco"],
    ["Mongolia","Монгол улс"], ["Montenegro","Црна Гора"], ["Morocco","المغرب‎"], ["Mozambique","Moçambique"],
    ["Myanmar","မြန်မာ"], ["Namibia","Namibia"], ["Nauru","Nauru"], ["Nepal","नेपाल"], ["Netherlands","Nederland"],
    ["New Zealand","Aotearoa"], ["Nicaragua","Nicaragua"], ["Niger","Niger"], ["Nigeria","Nigeria"],
    ["North Korea","조선민주주의인민공화국"], ["North Macedonia","Северна Македонија"], ["Norway","Norge"], ["Oman","عمان‎"],
    ["Pakistan","پاکستان‎"], ["Palau","Belau"], ["Panama","Panamá"], ["Papua New Guinea","Papua Niugini"],
    ["Paraguay","Paraguay"], ["Peru","Perú"], ["Philippines","Pilipinas"], ["Poland","Polska"],
    ["Portugal","Portugal"], ["Qatar","قطر‎"], ["Romania","România"], ["Russia","Россия"], ["Rwanda","Rwanda"],
    ["Saint Kitts and Nevis","Saint Kitts and Nevis"], ["Saint Lucia","Saint Lucia"],
    ["Saint Vincent and the Grenadines","Saint Vincent and the Grenadines"], ["Samoa","Samoa"],
    ["San Marino","San Marino"], ["Sao Tome and Principe","São Tomé e Príncipe"],
    ["Saudi Arabia","العربية السعودية"], ["Senegal","Sénégal"], ["Serbia","Србија"], ["Seychelles","Sesel"],
    ["Sierra Leone","Sierra Leone"], ["Singapore","Singapore"], ["Slovakia","Slovensko"], ["Slovenia","Slovenija"],
    ["Solomon Islands","Solomon Aelan"], ["Somalia","Soomaaliya"], ["South Africa","South Africa"],
    ["South Sudan","South Sudan"], ["Spain","España"], ["Sri Lanka","śrī laṃkāva"], ["Sudan","السودان‎"],
    ["Suriname","Suriname"], ["Sweden","Sverige"], ["Switzerland","Schweiz"], ["Syria","سوريا‎"], ["Taiwan","臺灣"],
    ["Tajikistan","Тоҷикистон"], ["Tanzania","Tanzania"], ["Thailand","ประเทศไทย"],
    ["Timor-Leste","Timór Lorosa'e"], ["Togo","Togo"], ["Tonga","Tonga"],
    ["Trinidad and Tobago","Trinidad and Tobago"], ["Tunisia","تونس‎"], ["Turkey","Türkiye"],
    ["Turkmenistan","Türkmenistan"], ["Tuvalu","Tuvalu"], ["Uganda","Uganda"], ["Ukraine","Україна"],
    ["United Arab Emirates","الإمارات العربية المتحدة"], ["United Kingdom","United Kingdom"],
    ["United States of America","United States of America"], ["Uruguay","Uruguay"], ["Uzbekistan","Oʻzbekiston"],
    ["Vanuatu","Vanuatu"], ["Vatican City","Città del Vaticano"], ["Venezuela","Venezuela"], ["Vietnam","Việt Nam"],
    ["Yemen","اليَمَن‎"], ["Zambia","Zambia"], ["Zimbabwe","Zimbabwe"]
  ].map(([name, nativeName]) => ({ name, nativeName }));

  /* ---------- match_locations.js ---------- */
  function foldText(value) {
    return String(value ?? "")
      .normalize("NFKD")
      .replace(/[\u0300-\u036f]/g, "")
      .toLowerCase()
      .replace(/ß/g, "ss")
      .replace(/[^a-z0-9]+/g, " ")
      .trim();
  }

  function displayText(value) {
    return String(value ?? "").replace(/\b\w/g, (character) => character.toUpperCase());
  }

  function containsPhrase(haystack, needle) {
    return ` ${haystack} `.includes(` ${needle} `);
  }

  function byLengthDesc(entries) {
    return [...entries].sort((a, b) => b[0].length - a[0].length);
  }
  const US_STATE_ALIAS_TO_NAME_BY_LENGTH = byLengthDesc(Object.entries(US_STATE_ALIAS_TO_NAME));
  const US_STATE_NAMES_BY_LENGTH = [...US_STATE_NAMES].sort((a, b) => b.length - a.length);
  function guessHistoricalUsStateLabel(text) {
    const normalized = foldText(text);
    if (!normalized) {
      return null;
    }

    for (const [alias, stateName] of US_STATE_ALIAS_TO_NAME_BY_LENGTH) {
      if (containsPhrase(normalized, alias)) {
        return stateName;
      }
    }

    if ([...HISTORICAL_US_MARKERS].some((marker) => containsPhrase(normalized, marker))) {
      for (const stateName of US_STATE_NAMES_BY_LENGTH) {
        if (containsPhrase(normalized, stateName)) {
          return displayText(stateName);
        }
      }
    }

    return null;
  }

  /* ---------- match_places.js ---------- */
  const US = "United States";
  const ISLE_NATIONS = ["England", "Scotland", "Wales", "Ireland", "Northern Ireland"];
  const CONTINENTS = ["africa", "southern africa", "asia", "europe", "north america", "south america", "oceania"];

  /** "U.S.A." → "usa", "Québec" → "quebec". Names in other scripts, which foldText empties, are just lowercased. */
  function placeKey(name) {
    const text = String(name || "").trim();
    return (foldText(text) || text.toLowerCase()).replace(/\b(\w) (?=\w\b)/g, "$1").replace(/^the /, "");
  }

  // key → { label, possible }: the country, and every country that the name could mean.
  const PLACES = new Map();
  const addPlaces = (names, label, possible = [label]) =>
    [...names].forEach((name) => PLACES.set(placeKey(name), { label, possible }));

  MODERN_COUNTRY_NAMES.forEach((name) => addPlaces([name], name));
  Object.entries(ALIASES).forEach(([alias, label]) => addPlaces([alias], label));
  countries.forEach(({ name, nativeName }) => {
    const label = PLACES.get(placeKey(name))?.label || name;
    addPlaces([name, nativeName], label);
  });
  addPlaces(["America"], US);
  addPlaces(["England"], "England");
  addPlaces(["Scotland"], "Scotland");
  addPlaces(["Wales", "Cymru"], "Wales");
  // Ireland was one country until 1922.
  addPlaces(["Ireland", "Éire", "Republic of Ireland"], "Ireland", ["Ireland", "Northern Ireland"]);
  addPlaces(["Northern Ireland"], "Northern Ireland", ["Ireland", "Northern Ireland"]);
  Object.entries(ALIASES)
    .filter(([alias, label]) => label === "United Kingdom" && !ISLE_NATIONS.some((nation) => placeKey(nation) === alias))
    .forEach(([alias]) => addPlaces([alias], "United Kingdom", ISLE_NATIONS));
  addPlaces(["GB"], "United Kingdom", ISLE_NATIONS);
  addPlaces(["British America", "British Colonial America", "Colonial America"], "British America", [US, "Canada"]);

  // States, provinces and the like: key → the usual name's key, so that "MA" is the same as "Massachusetts".
  const REGIONS = new Map();
  const addRegions = (entries, country, possible) =>
    entries.forEach(([name, usualName]) => {
      REGIONS.set(placeKey(name), placeKey(usualName));
      addPlaces([name], country, possible);
    });
  const asEntries = (names) => names.map((name) => [name, name]);

  addPlaces(CANADA_REGIONS, "Canada");
  addPlaces(AUSTRALIA_REGIONS, "Australia");
  addPlaces(SOUTH_AFRICA_REGIONS, "South Africa");
  addRegions([...asEntries([...US_STATE_NAMES, ...US_TERRITORY_REGIONS])], US);
  addRegions(asEntries(["New England", "Dakota Territory", "Indian Territory"]), US);
  addRegions(Object.entries(CANADA_REGION_LABELS), "Canada");
  addRegions(Object.entries(AUSTRALIA_REGION_LABELS), "Australia");
  addRegions(
    asEntries(
      ["Cape Province", "Kaapprovinsie", "Natal"].concat([...SOUTH_AFRICA_REGIONS].filter((name) => !/^south afr/.test(name)))
    ),
    "South Africa"
  );
  addRegions([["Georgia", "Georgia"]], "Georgia", [US, "Georgia"]);
  addRegions([["Victoria", "Victoria"]], "Victoria", ["Australia", "Canada"]);

  // For places typed without commas, e.g. "Hobart Tasmania Australia" or "Godfrey Bourbon County Kansas".
  // Built before the abbreviations are added, as those could be the end of any name.
  const TRAILING_LABELS = [US, "Canada", "Australia", "New Zealand", "South Africa", "Georgia", "Victoria", ...ISLE_NATIONS];
  const TRAILING_PLACE = new RegExp(
    `(?:^|\\s)(${[...PLACES.keys()]
      .filter((key) => TRAILING_LABELS.includes(PLACES.get(key).label) || PLACES.get(key).label === "United Kingdom")
      // Not "South America"
      .filter((key) => (key.length > 2 || key === "uk" || key === "us") && key !== "america")
      .sort((a, b) => b.length - a.length)
      .join("|")})$`
  );

  addRegions(Object.entries(US_STATE_ABBREVIATION_TO_NAME), US);
  addRegions(Object.entries(US_STATE_ALIAS_TO_NAME), US);
  addRegions(Object.entries(US_STATE_CODE_TO_NAME), US);
  // Codes that could also be a country or another state.
  addRegions([["CA", "California"]], US, [US, "Canada"]);
  addRegions([["DE", "Delaware"]], US, [US, "Germany"]);
  addRegions([["IN", "Indiana"]], US, [US, "India"]);
  addRegions([["WA", "Washington"]], US, [US, "Australia"]);
  addRegions(
    Object.entries({
      AB: "Alberta",
      BC: "British Columbia",
      MB: "Manitoba",
      NB: "New Brunswick",
      NS: "Nova Scotia",
      ON: "Ontario",
      Ont: "Ontario",
      PEI: "Prince Edward Island",
      QC: "Quebec",
      Que: "Quebec",
      SK: "Saskatchewan",
    }),
    "Canada"
  );
  addRegions(
    Object.entries({ NSW: "New South Wales", QLD: "Queensland", TAS: "Tasmania", VIC: "Victoria" }),
    "Australia"
  );

  // Countries whose borders moved so much that one birthplace may be recorded under any of them.
  const SHIFTING_BORDERS = [
    (
      "Albania,Armenia,Austria,Azerbaijan,Belarus,Belgium,Bosnia and Herzegovina,Bulgaria,Croatia,Cyprus,Czech Republic," +
      "Denmark,Estonia,Finland,France,Georgia,Germany,Greece,Hungary,Iceland,Israel,Italy,Jordan,Kosovo,Latvia,Lebanon," +
      "Liechtenstein,Lithuania,Luxembourg,Moldova,Montenegro,Netherlands,North Macedonia,Norway,Palestine,Poland,Romania," +
      "Russia,Serbia,Slovakia,Slovenia,Sweden,Switzerland,Syria,Turkey,Ukraine,Yugoslavia"
    ).split(","),
    ["India", "Pakistan", "Bangladesh", "Myanmar"],
    ["North Korea", "South Korea"],
    ["Sudan", "South Sudan"],
    ["Spain", "Portugal"],
    [US, "Mexico"],
  ];

  const splitPlace = (place) =>
    String(place || "")
      .split(",")
      .map((part) => part.trim())
      .filter((part) => part && !CONTINENTS.includes(placeKey(part)));

  /** The key in PLACES for the last part of a place, or undefined. */
  function lastPartKey(part) {
    const key = placeKey(part);
    if (PLACES.has(key)) return key;
    // "Orange Free State Republic"
    const shorter = key.replace(/ (territory|republic)$/, "");
    if (PLACES.has(shorter)) return shorter;
    // "Province of Pennsylvania", "Virginia Colony"
    const historicalState = guessHistoricalUsStateLabel(part);
    if (historicalState) return placeKey(historicalState);
    // "Boston MA" or "Boston MA 02134", but not "born in"
    const code = part.replace(/\./g, "").match(/\s([A-Z]{2})(?:\s+\d{5}(?:-\d{4})?)?$/)?.[1];
    if (code && US_STATE_CODE_TO_NAME[code]) return placeKey(code);
    // "New Ireland" isn't Ireland
    return /\bnew (ireland|scotland)$/.test(key) ? undefined : key.match(TRAILING_PLACE)?.[1];
  }

  /**
   * The country of a place, as { label, possible }, where `possible` lists every country it could mean
   * ("UK" may be Scotland). Null if it isn't recognised, e.g. a lone town.
   */
  function placeCountry(location) {
    const parts = splitPlace(location);
    if (!parts.length) return null;
    const country = PLACES.get(lastPartKey(parts[parts.length - 1]));
    // "Wigtownshire, Scotland, United Kingdom" → Scotland
    if (country?.label === "United Kingdom" && parts.length > 1) {
      const nation = PLACES.get(placeKey(parts[parts.length - 2]));
      if (ISLE_NATIONS.includes(nation?.label)) return nation;
    }
    return country || null;
  }

  /** True only if both places have a recognised country and they can't be the same one. */
  function countriesConflict(a, b) {
    if (!a || !b) return false;
    return !a.possible.some(
      (one) =>
        b.possible.includes(one) ||
        SHIFTING_BORDERS.some((group) => group.includes(one) && b.possible.some((other) => group.includes(other)))
    );
  }

  /** Whether one part of a place is a country, in any of its names, and not a state or province. */
  function isCountryName(part) {
    const key = placeKey(part);
    return PLACES.has(key) && !REGIONS.has(key);
  }

  /** One form for every way of writing a part: "USA" and "United States", "MA" and "Massachusetts", "Co. Cork" and "Cork". */
  function partKey(part) {
    const key = placeKey(part);
    if (REGIONS.has(key)) return REGIONS.get(key);
    if (PLACES.has(key)) return placeKey(PLACES.get(key).label);
    const historicalState = guessHistoricalUsStateLabel(part);
    if (historicalState) return placeKey(historicalState);
    return key.replace(/^(county|co) /, "").replace(/ (county|co)$/, "");
  }

  const isSamePlacePart = (one, other) => partKey(one) === partKey(other);

  /** A place's parts from the country down, adding the country after a state or province, and leaving out the UK. */
  function partsFromCountry(place) {
    const parts = splitPlace(place);
    const last = parts[parts.length - 1];
    if (parts.length > 1 && PLACES.get(placeKey(last))?.label === "United Kingdom") {
      parts.pop();
    } else if (REGIONS.has(partKey(last))) {
      const { label, possible } = PLACES.get(partKey(last));
      if (possible.length === 1) parts.push(label);
    }
    return parts.reverse();
  }

  /**
   * The parts two places have in common, counting back from the country, as they're written in the second:
   * "Manchester, Lancashire, England" and "Liverpool, Lancashire, England, United Kingdom" share ["Lancashire", "England"].
   * `total` is how many parts the longer place has (leaving out the United Kingdom).
   */
  function sharedPlaceParts(a, b) {
    const [partsA, partsB] = [a, b].map(partsFromCountry);
    const shared = partsB.filter((part, i) => partsA[i] && isSamePlacePart(partsA[i], part));
    return { shared: shared.reverse(), total: Math.max(partsA.length, partsB.length) };
  }

  /* ---------- match_likelihood.js ---------- */
  const YEAR_MARGIN = 10;
  const VAGUE_YEAR_MARGIN = 20;

  const MONTHS = ["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"];

  const QUALIFIERS = [
    [/^(?:abt|about|circa|ca|c|est|guess|uncertain)\b\.?\s*/i, "about"],
    [/^(?:bef|before|by)\b\.?\s*/i, "before"],
    [/^(?:aft|after)\b\.?\s*/i, "after"],
  ];

  const STATUS_QUALIFIERS = { guess: "about", before: "before", after: "after" };

  /**
   * Reads a date as WikiTree shows it or as a user types it: "abt 1850", "07 Sep 1849", "Sep 1849",
   * "September 7, 1849", "1849-09-07", "1850s". Doesn't use Date, whose reading of these depends on the time zone.
   * `status` is the form's radio button value for the date, if there is one.
   * Returns null if there is no year; month and day are 0 when unknown.
   */
  function parseMatchDate(text, status = "") {
    let rest = String(text || "")
      .replace(/\s+/g, " ")
      .trim();
    let qualifier = STATUS_QUALIFIERS[status] || "";
    for (const [pattern, name] of QUALIFIERS) {
      if (pattern.test(rest)) {
        rest = rest.replace(pattern, "");
        qualifier = name;
        break;
      }
    }

    const iso = rest.match(/^(\d{4})-(\d{1,2})(?:-(\d{1,2}))?$/);
    if (iso) return { year: Number(iso[1]), month: Number(iso[2]), day: Number(iso[3] || 0), qualifier };

    const yearMatch = rest.match(/\b(\d{4})(s?)\b/);
    if (!yearMatch || Number(yearMatch[1]) === 0) return null;
    if (yearMatch[2]) qualifier = "decade";

    const monthMatch = rest.match(/\b(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*/i);
    const month = monthMatch ? MONTHS.indexOf(monthMatch[1].toLowerCase()) + 1 : 0;
    const dayMatch = month ? rest.replace(yearMatch[0], " ").match(/\b(\d{1,2})(?:st|nd|rd|th)?\b/i) : null;
    return { year: Number(yearMatch[1]), month, day: dayMatch ? Number(dayMatch[1]) : 0, qualifier };
  }

  /** "date" for the same exact day, "year" for the same year, "partial" if either is only "about", "before"..., or "". */
  function compareMatchDates(a, b) {
    if (!a || !b || a.year !== b.year || a.qualifier === "decade" || b.qualifier === "decade") return "";
    if (a.qualifier || b.qualifier) return "partial";
    return a.month && a.day && a.month === b.month && a.day === b.day ? "date" : "year";
  }

  /** Whether a suggestion's birth date is too far from one the user is sure of. */
  function datesConflict(sure, other) {
    if (!sure || !other || sure.qualifier) return false;
    const difference = sure.year - other.year;
    switch (other.qualifier) {
      case "before":
        return difference > YEAR_MARGIN;
      case "after":
        return difference < -YEAR_MARGIN;
      case "about":
      case "decade":
        return Math.abs(difference) > VAGUE_YEAR_MARGIN;
      default:
        return Math.abs(difference) > YEAR_MARGIN;
    }
  }

  function editDistance(a, b) {
    let previous = Array.from({ length: b.length + 1 }, (_, i) => i);
    for (let i = 1; i <= a.length; i++) {
      const row = [i];
      for (let j = 1; j <= b.length; j++) {
        row[j] = Math.min(previous[j] + 1, row[j - 1] + 1, previous[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
      }
      previous = row;
    }
    return previous[b.length];
  }

  // "Müller" → ["muller"], "Mary (Smith) Jones" → ["mary", "smith", "jones"]
  const nameWords = (name) =>
    String(name || "")
      .toLowerCase()
      .replace(/ß/g, "ss")
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .split(/[\s()]+/)
      .filter(Boolean);

  /** For sorting only: 0.5 for the same surname, 0.25 for a close spelling (Aitken/Aitkin), otherwise 0. */
  function surnameScore(surnames, fullName) {
    const candidates = nameWords(fullName).slice(1);
    let best = 0;
    surnames.flatMap(nameWords).forEach((surname) => {
      candidates.forEach((candidate) => {
        const distance = editDistance(surname, candidate);
        if (distance === 0) best = 0.5;
        else if (distance <= (surname.length >= 7 ? 2 : 1) && surname.length >= 4) best = Math.max(best, 0.25);
      });
    });
    return best;
  }

  /**
   * Whether none of a suggestion's names after the first is the new person's surname or a close spelling of it
   * (Clay for Clee, but not Aitkin for Aitken). False if the new person has no surname yet.
   */
  function differentSurname(person, match) {
    const surnames = [person.LastNameAtBirth, person.LastNameCurrent].filter((name) => nameWords(name).length);
    return surnames.length > 0 && nameWords(match.fullName).length > 1 && surnameScore(surnames, match.fullName) === 0;
  }

  /** How the dates compare if the first name and a surname are the same, otherwise null. */
  function sameNameDates(person, match) {
    const firstName = nameWords(person.FirstName)[0];
    const words = nameWords(match.fullName);
    const surnames = [person.LastNameAtBirth, person.LastNameCurrent].flatMap(nameWords);
    if (!firstName || words[0] !== firstName || !words.slice(1).some((word) => surnames.includes(word))) return null;
    const compare = (key) => compareMatchDates(parseMatchDate(person[key]), parseMatchDate(match[key]));
    return { birth: compare("BirthDate"), death: compare("DeathDate") };
  }

  /**
   * Why a suggestion is unlikely to be the new person, as { type: "country" | "date" | "surname" | "noPlace", text },
   * or null if it may be. `statuses` has the form's radio button values: { date, place }. The user is taken to be sure of
   * anything not marked as uncertain (or, for a date, as before or after).
   */
  function unlikelyReason(person, match, statuses = {}) {
    const sameName = sameNameDates(person, match);
    // The same name and the same exact day: never unlikely.
    if (sameName?.birth === "date" || sameName?.death === "date") return null;

    const country = statuses.place === "guess" ? null : placeCountry(person.BirthLocation);
    if (country) {
      const matchCountry = placeCountry(match.BirthLocation);
      if (countriesConflict(country, matchCountry)) {
        const label = `${/^United/.test(matchCountry.label) ? "the " : ""}${matchCountry.label}`;
        return { type: "country", text: `born in ${label}` };
      }
    }
    if (datesConflict(parseMatchDate(person.BirthDate, statuses.date), parseMatchDate(match.BirthDate))) {
      return { type: "date", text: `born more than ${YEAR_MARGIN} years apart` };
    }
    // Names have no "uncertain" button, so this counts whatever the form says.
    if (differentSurname(person, match)) return { type: "surname", text: "different surname" };
    // With no birthplace, it needs something else in its favour: the same name and birth year, or a death in the country.
    if (country && !String(match.BirthLocation || "").trim() && !sameName?.birth) {
      const deathCountry = placeCountry(match.DeathLocation);
      if (!deathCountry || countriesConflict(country, deathCountry)) return { type: "noPlace", text: "no birthplace given" };
    }
    return null;
  }

  const SHORT_COUNTRIES = [
    [/^(?:united states(?: of america)?|usa|u\.s\.a\.?|u\.s\.?)$/i, "US"],
    [/^(?:united kingdom|u\.k\.?)$/i, "UK"],
  ];
  const SHORT_QUALIFIERS = { about: "abt ", before: "bef ", after: "aft " };

  /** "Lincoln, Penobscot, Maine, United States" → "Maine, US": the last two parts, for a one-line summary. */
  function shortPlace(place) {
    return String(place || "")
      .split(",")
      .map((part) => part.trim())
      .filter(Boolean)
      .slice(-2)
      .map((part) => SHORT_COUNTRIES.reduce((text, [pattern, short]) => (pattern.test(text) ? short : text), part))
      .join(", ");
  }

  /** "07 Nov 1902" → "1902", "abt 19 Nov 1900" → "abt 1900", "1850s" → "1850s". "" with no year. */
  function shortDate(text) {
    const date = parseMatchDate(text);
    if (!date) return "";
    if (date.qualifier === "decade") return `${date.year}s`;
    return `${SHORT_QUALIFIERS[date.qualifier] || ""}${date.year}`;
  }

  /** A suggestion's life on one line: "1902 Maine, US – 1963", "abt 1903 Minnesota, US", "d. 1963". */
  function lifeSummary(match) {
    const part = (date, place) => [shortDate(date), shortPlace(place)].filter(Boolean).join(" ");
    const birth = part(match.BirthDate, match.BirthLocation);
    const death = part(match.DeathDate, match.DeathLocation);
    if (birth && death) return `${birth} – ${death}`;
    return birth || (death ? `d. ${death}` : "");
  }

  return { placeCountry, countriesConflict, isCountryName, isSamePlacePart, sharedPlaceParts, parseMatchDate, compareMatchDates, datesConflict, surnameScore, differentSurname, unlikelyReason, shortPlace, shortDate, lifeSummary };
})();
if (typeof module !== "undefined") module.exports = WBE;
