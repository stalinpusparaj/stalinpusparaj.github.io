// Festivals and special days for the Birthdays calendar, 2026 and 2027, built in (no network). Each one: id, name, the
// wish's heading (and its message where the borrowed occasion's would not fit), the card occasion whose theme and show it borrows (occ, an OCCASIONS id in game.js), its mark on the
// calendar (diya or rangoli; a lit day that is not India's or Nepal's names its own lamp in emoji: Eid's moon, the
// lantern, the menorah, so its reminder never wears Diwali's diya) and its days as YYYY-MM-DD. The moving festivals follow the Indian calendar as most
// panchangs list them (lunar days and moon sightings can put a region a day either way); the fixed days are fixed.
// Where the player is celebrating (country.js) decides which days show: c lists the only countries a day shows in
// (India's own national and regional days, another country's national day, a country's own Mother's Day), x the
// countries it does not show in (May's Mother's Day where a country keeps its own); a day with neither is everyone's.
(() => {
  const IN = ['IN'];
  // Lunar New Year shows everywhere but India (as the greeting cards offer it). Where the Lantern Festival lights the
  // streets, and where Hanukkah is most kept among the game's countries:
  const LANTERN = ['SG', 'MY', 'TW', 'HK', 'ID', 'PH', 'VN', 'TH'];
  const HANUKKAH = ['US', 'CA', 'GB', 'IE', 'FR', 'DE', 'NL', 'AU', 'NZ', 'AR', 'BR', 'MX', 'ZA', 'RU', 'UA'];
  // The Orthodox and Coptic churches keep Christmas on 7 January and their own Easter.
  const ORTHODOX = ['RU', 'UA', 'EG'];
  const ORTHODOX_XMAS = ['RU', 'EG']; // (Ukraine keeps Christmas on 25 December since 2023)
  // Nepal keeps its own days by the Bikram Sambat calendar: 1 Magh (Maghe Sankranti), 1 Baisakh (the New Year), Dashain's
  // Vijaya Dashami (the tika day, which can fall a day after India's Dussehra: 21 October 2026, India's the 20th) and
  // Tihar, shown on Laxmi Puja and again on Bhai Tika. Tihar's Laxmi Puja is the night India calls Diwali, so Nepal
  // sees Tihar there and not Diwali as well (x on Diwali below). Dates as Nepal's public holiday lists give them; 2027's
  // follow the calendar sites until the Panchanga committee publishes 2084 BS (Vijaya Dashami 2027: most give 10
  // October, some the 9th).
  const NP = ['NP'];
  // Home's next-day row (game.js nextOccasion) leads only with a day people around the player keep. A faith's festival
  // that is everyone's on the calendar names in `home` the countries where it is a public holiday or kept across the
  // country; elsewhere it stays on the calendar (and on Home for a player who asked to be reminded of it) but does not
  // lead Home for weeks: without this a player in Japan or Brazil saw Lunar New Year, the two Eids and Holi on Home for
  // most of the spring, and Hanukkah (no country's public holiday among the game's: an empty list) led in Brazil. New Year, Valentine's, Mother's and Father's Day, Christmas and Diwali (the game's own night)
  // have no list: everyone's on Home too.
  const LUNAR_HOME = [...LANTERN, 'KR'];
  const EID_HOME = ['IN', 'NP', 'PK', 'BD', 'LK', 'AE', 'SA', 'EG', 'TR', 'ID', 'MY', 'SG', 'PH', 'NG', 'KE'];
  const HOLI_HOME = ['IN', 'NP'];
  const EASTER_HOME = ['US', 'CA', 'GB', 'IE', 'AU', 'NZ', 'DE', 'FR', 'IT', 'ES', 'PT', 'NL', 'PL', 'BR', 'MX', 'AR', 'CL', 'CO', 'PE', 'ZA', 'KE', 'NG', 'PH', 'IN', 'LK', 'HK', 'SG', 'ID'];
  // Mother's Day away from May's second Sunday, by country.
  const MOTHERS = [
    { id: 'mothersday-uk', c: ['GB', 'IE'], dates: ['2026-03-15', '2027-03-07'] }, // Mothering Sunday, Lent's fourth
    { id: 'mothersday-arab', c: ['AE', 'SA', 'EG'], dates: ['2026-03-21', '2027-03-21'] },
    { id: 'mothersday-mx', c: ['MX'], dates: ['2026-05-10', '2027-05-10'] },
    { id: 'mothersday-es', c: ['ES', 'PT'], dates: ['2026-05-03', '2027-05-02'] }, // May's first Sunday
    { id: 'mothersday-pl', c: ['PL'], dates: ['2026-05-26', '2027-05-26'] },
    { id: 'mothersday-kr', c: ['KR'], dates: ['2026-05-08', '2027-05-08'] }, // Parents' Day
    { id: 'mothersday-ar', c: ['AR'], dates: ['2026-10-18', '2027-10-17'] }, // October's third Sunday
    { id: 'mothersday-ru', c: ['RU'], dates: ['2026-11-29', '2027-11-28'] }, // November's last Sunday
    { id: 'mothersday-fr', c: ['FR'], dates: ['2026-05-31', '2027-05-30'] }, // May's last Sunday (unless it is Pentecost)
    { id: 'mothersday-th', c: ['TH'], dates: ['2026-08-12', '2027-08-12'] }, // the Queen Mother's birthday
    { id: 'mothersday-id', c: ['ID'], dates: ['2026-12-22', '2027-12-22'] },
  ].map((m) => ({ name: 'Mother’s Day', head: 'Happy Mother’s Day', occ: 'mothersday', mark: 'rangoli', ...m }));
  // A country's own national day: fireworks are how most of them end, so the wish borrows New Year's golden show.
  const nation = (id, c, name, head, msg, dates) => ({ id, c: [c], name, head, msg, occ: 'newyear', mark: 'rangoli', dates });
  const FESTIVALS = [
    { id: 'newyear', name: 'New Year', head: 'Happy New Year', occ: 'newyear', mark: 'rangoli', dates: ['2026-01-01', '2027-01-01'] },
    { id: 'orthodoxchristmas', name: 'Orthodox Christmas', c: ORTHODOX_XMAS, head: 'Merry Christmas', occ: 'christmas', mark: 'rangoli', dates: ['2026-01-07', '2027-01-07'] },
    { id: 'lohri', name: 'Lohri', c: IN, head: 'Happy Lohri', occ: 'pongal', mark: 'diya', dates: ['2026-01-13', '2027-01-13'] },
    { id: 'sankranti', name: 'Makar Sankranti', c: IN, head: 'Happy Makar Sankranti', occ: 'pongal', mark: 'rangoli', dates: ['2026-01-14', '2027-01-15'] },
    { id: 'pongal', name: 'Pongal', c: IN, head: 'Happy Pongal', occ: 'pongal', mark: 'rangoli', dates: ['2026-01-14', '2027-01-15'] },
    { id: 'maghesankranti', name: 'Maghe Sankranti', c: NP, head: 'Happy Maghe Sankranti', occ: 'pongal', msg: 'May Maghe Sankranti bring you warmth, good health and sweet days with family.', mark: 'rangoli', dates: ['2026-01-15', '2027-01-15'] },
    { id: 'republic', name: 'Republic Day', c: IN, head: 'Happy Republic Day', occ: 'independence', mark: 'rangoli', dates: ['2026-01-26', '2027-01-26'] },
    { id: 'lunarnewyear', name: 'Lunar New Year', x: IN, home: LUNAR_HOME, head: 'Happy Lunar New Year', occ: 'lunarnewyear', mark: 'diya', emoji: '🏮', dates: ['2026-02-17', '2027-02-06'] },
    { id: 'valentine', name: 'Valentine’s Day', head: 'Happy Valentine’s Day', occ: 'valentine', mark: 'rangoli', dates: ['2026-02-14', '2027-02-14'] },
    { id: 'lantern', name: 'Lantern Festival', c: LANTERN, head: 'Happy Lantern Festival', occ: 'lunarnewyear', msg: 'May the lanterns light your way to a bright and lucky year.', mark: 'diya', emoji: '🏮', dates: ['2026-03-03', '2027-02-20'] },
    { id: 'holi', name: 'Holi', home: HOLI_HOME, head: 'Happy Holi', occ: 'holi', mark: 'rangoli', dates: ['2026-03-04', '2027-03-22'] },
    { id: 'ugadi', name: 'Ugadi / Gudi Padwa', c: IN, head: 'Happy Ugadi', occ: 'newyear', mark: 'rangoli', dates: ['2026-03-19', '2027-04-07'] },
    { id: 'eid', name: 'Eid al-Fitr', home: EID_HOME, head: 'Eid Mubarak', occ: 'eid', mark: 'diya', emoji: '🌙', dates: ['2026-03-20', '2027-03-10'] },
    { id: 'easter', name: 'Easter', home: EASTER_HOME, head: 'Happy Easter', occ: 'justbecause', msg: 'Wishing you a joyful Easter full of hope, light and new beginnings.', mark: 'rangoli', dates: ['2026-04-05', '2027-03-28'] },
    { id: 'orthodoxeaster', name: 'Orthodox Easter', c: ORTHODOX, head: 'Happy Easter', occ: 'justbecause', msg: 'Wishing you a joyful Easter full of hope, light and new beginnings.', mark: 'rangoli', dates: ['2026-04-12', '2027-05-02'] },
    { id: 'songkran', name: 'Songkran', c: ['TH'], head: 'Happy Songkran', occ: 'newyear', msg: 'Happy Thai New Year! May the water wash the old year away and bring you joy.', mark: 'rangoli', dates: ['2026-04-13', '2027-04-13'] },
    { id: 'puthandu', name: 'Tamil New Year', c: IN, head: 'Happy Tamil New Year', occ: 'newyear', mark: 'rangoli', dates: ['2026-04-14', '2027-04-14'] },
    { id: 'nepalinewyear', name: 'Nepali New Year', c: NP, head: 'Happy New Year', occ: 'newyear', mark: 'rangoli', dates: ['2026-04-14', '2027-04-14'] },
    { id: 'vishu', name: 'Vishu', c: IN, head: 'Happy Vishu', occ: 'onam', msg: 'May this Vishu fill your year with light, plenty and golden konna flowers.', mark: 'diya', dates: ['2026-04-14', '2027-04-15'] },
    { id: 'mothersday', name: 'Mother’s Day', x: MOTHERS.flatMap((m) => m.c), head: 'Happy Mother’s Day', occ: 'mothersday', mark: 'rangoli', dates: ['2026-05-10', '2027-05-09'] },
    ...MOTHERS,
    // Eid al-Adha, by the moon (a day either way where it is sighted), as the cards' Eid days have it.
    { id: 'eidadha', name: 'Eid al-Adha', home: EID_HOME, head: 'Eid Mubarak', occ: 'eid', mark: 'diya', emoji: '🌙', dates: ['2026-05-27', '2027-05-17'] },
    { id: 'fathersday', name: 'Father’s Day', head: 'Happy Father’s Day', occ: 'fathersday', mark: 'rangoli', dates: ['2026-06-21', '2027-06-20'] },
    nation('ph', 'PH', 'Independence Day', 'Happy Independence Day', 'Happy Independence Day! A sky full of fireworks for you.', ['2026-06-12', '2027-06-12']),
    nation('canadaday', 'CA', 'Canada Day', 'Happy Canada Day', 'Happy Canada Day! A sky full of red and white for you.', ['2026-07-01', '2027-07-01']),
    nation('july4', 'US', 'Fourth of July', 'Happy Fourth of July', 'Happy Fourth of July! Here’s to fireworks, family and freedom.', ['2026-07-04', '2027-07-04']),
    nation('bastille', 'FR', 'Bastille Day', 'Happy Bastille Day', 'Happy Bastille Day! A sky full of fireworks for you.', ['2026-07-14', '2027-07-14']),
    nation('sg', 'SG', 'National Day', 'Happy National Day', 'Happy National Day! A sky full of fireworks for you.', ['2026-08-09', '2027-08-09']),
    nation('pk', 'PK', 'Independence Day', 'Happy Independence Day', 'Happy Independence Day! A sky full of fireworks for you.', ['2026-08-14', '2027-08-14']),
    { id: 'independence', name: 'Independence Day', c: IN, head: 'Happy Independence Day', occ: 'independence', mark: 'rangoli', dates: ['2026-08-15', '2027-08-15'] },
    nation('id', 'ID', 'Independence Day', 'Happy Independence Day', 'Happy Independence Day! A sky full of fireworks for you.', ['2026-08-17', '2027-08-17']),
    { id: 'onam', name: 'Onam', c: IN, head: 'Happy Onam', occ: 'onam', mark: 'rangoli', dates: ['2026-08-26', '2027-09-12'] },
    { id: 'rakhi', name: 'Raksha Bandhan', c: IN, head: 'Happy Raksha Bandhan', occ: 'rakhi', mark: 'rangoli', dates: ['2026-08-28', '2027-08-17'] },
    nation('my', 'MY', 'National Day', 'Happy National Day', 'Happy National Day! A sky full of fireworks for you.', ['2026-08-31', '2027-08-31']),
    nation('vn', 'VN', 'National Day', 'Happy National Day', 'Happy National Day! A sky full of fireworks for you.', ['2026-09-02', '2027-09-02']),
    { id: 'teachersday', name: 'Teachers’ Day', c: IN, head: 'Happy Teachers’ Day', occ: 'teachersday', mark: 'rangoli', dates: ['2026-09-05', '2027-09-05'] },
    nation('br', 'BR', 'Independence Day', 'Happy Independence Day', 'Happy Independence Day! A sky full of fireworks for you.', ['2026-09-07', '2027-09-07']),
    { id: 'ganesh', name: 'Ganesh Chaturthi', c: IN, head: 'Ganpati Bappa Morya', occ: 'ganesh', mark: 'diya', dates: ['2026-09-14', '2027-09-04'] },
    nation('mx', 'MX', 'Independence Day', 'Happy Independence Day', 'Happy Independence Day! A sky full of fireworks for you.', ['2026-09-16', '2027-09-16']),
    { id: 'navratri', name: 'Navratri', c: IN, head: 'Happy Navratri', occ: 'navratri', mark: 'diya', dates: ['2026-10-11', '2027-09-30'] },
    { id: 'durgapuja', name: 'Durga Puja', c: IN, head: 'Happy Durga Puja', occ: 'durgapuja', mark: 'diya', dates: ['2026-10-18', '2027-10-07'] },
    { id: 'dussehra', name: 'Dussehra', c: IN, head: 'Happy Dussehra', occ: 'durgapuja', msg: 'May good always win over evil in your life. Happy Dussehra!', mark: 'diya', dates: ['2026-10-20', '2027-10-09'] },
    { id: 'dashain', name: 'Dashain', c: NP, head: 'Happy Dashain', occ: 'durgapuja', msg: 'May this Dashain bring you blessings, good health and happy days with family.', mark: 'rangoli', dates: ['2026-10-21', '2027-10-10'] },
    { id: 'diwali', name: 'Diwali', x: NP, head: 'Happy Diwali', occ: 'diwali', mark: 'diya', dates: ['2026-11-08', '2027-10-29'] },
    { id: 'tihar', name: 'Tihar', c: NP, head: 'Happy Tihar', occ: 'diwali', msg: 'May the lights of Tihar fill your home with joy, peace and prosperity.', mark: 'diya', dates: ['2026-11-08', '2027-10-29'] },
    { id: 'bhaitika', name: 'Bhai Tika', c: NP, head: 'Happy Bhai Tika', occ: 'bhaidooj', msg: 'May the bond between us keep shining bright. Happy Bhai Tika!', mark: 'rangoli', dates: ['2026-11-11', '2027-10-31'] },
    { id: 'childrensday', name: 'Children’s Day', c: IN, head: 'Happy Children’s Day', occ: 'justbecause', msg: 'Stay curious, keep laughing and never stop shining. Happy Children’s Day!', mark: 'rangoli', dates: ['2026-11-14', '2027-11-14'] },
    { id: 'karthigai', name: 'Karthigai Deepam', c: IN, head: 'Happy Karthigai Deepam', occ: 'diwali', mark: 'diya', dates: ['2026-11-24', '2027-12-12'] },
    // Hanukkah's first candle is lit at sundown on its eve.
    { id: 'hanukkah', name: 'Hanukkah', c: HANUKKAH, home: [], head: 'Happy Hanukkah', occ: 'justbecause', msg: 'May the eight nights of Hanukkah fill your home with light, love and joy.', mark: 'diya', emoji: '🕎', dates: ['2026-12-04', '2027-12-24'] },
    { id: 'christmas', name: 'Christmas', head: 'Merry Christmas', occ: 'christmas', mark: 'rangoli', dates: ['2026-12-25', '2027-12-25'] },
  ];
  // The player's country (country.js); without it, India, as the game was before it knew where you are.
  const here = () => (typeof window !== 'undefined' && window.LUTSCountry ? window.LUTSCountry.code() : 'IN');
  // Whether a day shows in a country ('XX', somewhere else, gets everyone's days only).
  const shows = (f, cc = here()) => (f.c ? f.c.includes(cc) : !(f.x && f.x.includes(cc)));
  // Every festival on a day: { 'YYYY-MM-DD': [festival, …] }, then only the ones the country keeps.
  const byDay = {};
  for (const f of FESTIVALS) for (const d of f.dates) (byDay[d] = byDay[d] || []).push(f);
  // Whether a day may lead Home's next-day row in a country (see LUNAR_HOME above); the calendar does not ask this.
  const leads = (f, cc = here()) => shows(f, cc) && (!f.home || f.home.includes(cc));
  const api = {
    list: FESTIVALS,
    shows,
    leads,
    in: (cc = here()) => FESTIVALS.filter((f) => shows(f, cc)),
    on: (key, cc = here()) => (byDay[key] || []).filter((f) => shows(f, cc)),
  };
  if (typeof window !== 'undefined') window.LUTSFestivals = api;
  if (typeof module !== 'undefined') module.exports = api;
})();
