// Festivals and special days for the Birthdays calendar, 2026 and 2027, built in (no network). Each one: id, name, the
// wish's heading (and its message where the borrowed occasion's would not fit), the card occasion whose theme and show it borrows (occ, an OCCASIONS id in game.js), its mark on the
// calendar (diya or rangoli) and its days as YYYY-MM-DD. The moving festivals follow the Indian calendar as most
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
    { id: 'republic', name: 'Republic Day', c: IN, head: 'Happy Republic Day', occ: 'independence', mark: 'rangoli', dates: ['2026-01-26', '2027-01-26'] },
    { id: 'lunarnewyear', name: 'Lunar New Year', x: IN, head: 'Happy Lunar New Year', occ: 'lunarnewyear', mark: 'diya', dates: ['2026-02-17', '2027-02-06'] },
    { id: 'valentine', name: 'Valentine’s Day', head: 'Happy Valentine’s Day', occ: 'valentine', mark: 'rangoli', dates: ['2026-02-14', '2027-02-14'] },
    { id: 'lantern', name: 'Lantern Festival', c: LANTERN, head: 'Happy Lantern Festival', occ: 'lunarnewyear', msg: 'May the lanterns light your way to a bright and lucky year.', mark: 'diya', dates: ['2026-03-03', '2027-02-20'] },
    { id: 'holi', name: 'Holi', head: 'Happy Holi', occ: 'holi', mark: 'rangoli', dates: ['2026-03-04', '2027-03-22'] },
    { id: 'ugadi', name: 'Ugadi / Gudi Padwa', c: IN, head: 'Happy Ugadi', occ: 'newyear', mark: 'rangoli', dates: ['2026-03-19', '2027-04-07'] },
    { id: 'eid', name: 'Eid al-Fitr', head: 'Eid Mubarak', occ: 'eid', mark: 'diya', dates: ['2026-03-20', '2027-03-10'] },
    { id: 'easter', name: 'Easter', head: 'Happy Easter', occ: 'justbecause', msg: 'Wishing you a joyful Easter full of hope, light and new beginnings.', mark: 'rangoli', dates: ['2026-04-05', '2027-03-28'] },
    { id: 'orthodoxeaster', name: 'Orthodox Easter', c: ORTHODOX, head: 'Happy Easter', occ: 'justbecause', msg: 'Wishing you a joyful Easter full of hope, light and new beginnings.', mark: 'rangoli', dates: ['2026-04-12', '2027-05-02'] },
    { id: 'songkran', name: 'Songkran', c: ['TH'], head: 'Happy Songkran', occ: 'newyear', msg: 'Happy Thai New Year! May the water wash the old year away and bring you joy.', mark: 'rangoli', dates: ['2026-04-13', '2027-04-13'] },
    { id: 'puthandu', name: 'Tamil New Year', c: IN, head: 'Happy Tamil New Year', occ: 'newyear', mark: 'rangoli', dates: ['2026-04-14', '2027-04-14'] },
    { id: 'vishu', name: 'Vishu', c: IN, head: 'Happy Vishu', occ: 'onam', msg: 'May this Vishu fill your year with light, plenty and golden konna flowers.', mark: 'diya', dates: ['2026-04-14', '2027-04-15'] },
    { id: 'mothersday', name: 'Mother’s Day', x: MOTHERS.flatMap((m) => m.c), head: 'Happy Mother’s Day', occ: 'mothersday', mark: 'rangoli', dates: ['2026-05-10', '2027-05-09'] },
    ...MOTHERS,
    // Eid al-Adha, by the moon (a day either way where it is sighted), as the cards' Eid days have it.
    { id: 'eidadha', name: 'Eid al-Adha', head: 'Eid Mubarak', occ: 'eid', mark: 'diya', dates: ['2026-05-27', '2027-05-17'] },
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
    { id: 'diwali', name: 'Diwali', head: 'Happy Diwali', occ: 'diwali', mark: 'diya', dates: ['2026-11-08', '2027-10-29'] },
    { id: 'childrensday', name: 'Children’s Day', c: IN, head: 'Happy Children’s Day', occ: 'justbecause', msg: 'Stay curious, keep laughing and never stop shining. Happy Children’s Day!', mark: 'rangoli', dates: ['2026-11-14', '2027-11-14'] },
    { id: 'karthigai', name: 'Karthigai Deepam', c: IN, head: 'Happy Karthigai Deepam', occ: 'diwali', mark: 'diya', dates: ['2026-11-24', '2027-12-12'] },
    // Hanukkah's first candle is lit at sundown on its eve.
    { id: 'hanukkah', name: 'Hanukkah', c: HANUKKAH, head: 'Happy Hanukkah', occ: 'justbecause', msg: 'May the eight nights of Hanukkah fill your home with light, love and joy.', mark: 'diya', dates: ['2026-12-04', '2027-12-24'] },
    { id: 'christmas', name: 'Christmas', head: 'Merry Christmas', occ: 'christmas', mark: 'rangoli', dates: ['2026-12-25', '2027-12-25'] },
  ];
  // The player's country (country.js); without it, India, as the game was before it knew where you are.
  const here = () => (typeof window !== 'undefined' && window.LUTSCountry ? window.LUTSCountry.code() : 'IN');
  // Whether a day shows in a country ('XX', somewhere else, gets everyone's days only).
  const shows = (f, cc = here()) => (f.c ? f.c.includes(cc) : !(f.x && f.x.includes(cc)));
  // Every festival on a day: { 'YYYY-MM-DD': [festival, …] }, then only the ones the country keeps.
  const byDay = {};
  for (const f of FESTIVALS) for (const d of f.dates) (byDay[d] = byDay[d] || []).push(f);
  const api = {
    list: FESTIVALS,
    shows,
    in: (cc = here()) => FESTIVALS.filter((f) => shows(f, cc)),
    on: (key, cc = here()) => (byDay[key] || []).filter((f) => shows(f, cc)),
  };
  if (typeof window !== 'undefined') window.LUTSFestivals = api;
  if (typeof module !== 'undefined') module.exports = api;
})();
