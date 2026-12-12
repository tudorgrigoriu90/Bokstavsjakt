-- Romania (ro): the country's registry row, the content of
-- packages/game-core/src/languages/ro.json. Generated: node scripts/gen-countries.mjs --sql ro
-- (supabase/tests/countries.test.ts fails when the two differ; a changed JSON needs a new migration).

select bj.register_language($country$
{
  "code": "ro",
  "order": 2,
  "enabled": true,
  "flag": "🇷🇴",
  "name": "România",
  "nameEn": "Romania",
  "names": {
    "sv": "Rumänien"
  },
  "uiLanguage": "ro",
  "locale": "ro-RO",
  "timeZone": "Europe/Bucharest",
  "utcOffsetMinutes": 120,
  "alphabet": [
    "A",
    "B",
    "C",
    "D",
    "E",
    "F",
    "G",
    "H",
    "I",
    "J",
    "K",
    "L",
    "M",
    "N",
    "O",
    "P",
    "Q",
    "R",
    "S",
    "T",
    "U",
    "V",
    "W",
    "X",
    "Y",
    "Z"
  ],
  "defaultPool": [
    "A",
    "B",
    "C",
    "D",
    "E",
    "F",
    "G",
    "H",
    "I",
    "J",
    "L",
    "M",
    "N",
    "O",
    "P",
    "R",
    "S",
    "T",
    "U",
    "V",
    "Z"
  ],
  "neverFold": [],
  "folding": {
    "ă": "a",
    "â": "a",
    "î": "i",
    "ș": "s",
    "ş": "s",
    "ț": "t",
    "ţ": "t",
    "à": "a",
    "á": "a",
    "ä": "a",
    "å": "a",
    "ã": "a",
    "ā": "a",
    "ą": "a",
    "æ": "ae",
    "ç": "c",
    "ć": "c",
    "č": "c",
    "ď": "d",
    "đ": "d",
    "ð": "d",
    "è": "e",
    "é": "e",
    "ê": "e",
    "ë": "e",
    "ē": "e",
    "ė": "e",
    "ę": "e",
    "ě": "e",
    "ğ": "g",
    "ì": "i",
    "í": "i",
    "ï": "i",
    "ī": "i",
    "į": "i",
    "ı": "i",
    "ł": "l",
    "ľ": "l",
    "ĺ": "l",
    "ñ": "n",
    "ń": "n",
    "ň": "n",
    "ò": "o",
    "ó": "o",
    "ô": "o",
    "õ": "o",
    "ö": "o",
    "ø": "o",
    "ō": "o",
    "ő": "o",
    "œ": "oe",
    "ř": "r",
    "ŕ": "r",
    "ś": "s",
    "š": "s",
    "ß": "ss",
    "ť": "t",
    "þ": "th",
    "ù": "u",
    "ú": "u",
    "û": "u",
    "ü": "u",
    "ū": "u",
    "ů": "u",
    "ű": "u",
    "ų": "u",
    "ý": "y",
    "ÿ": "y",
    "ź": "z",
    "ż": "z",
    "ž": "z"
  },
  "articles": [
    "un",
    "o",
    "the"
  ],
  "firstLetterArticle": "either",
  "monthsShort": [
    "ian",
    "feb",
    "mar",
    "apr",
    "mai",
    "iun",
    "iul",
    "aug",
    "sept",
    "oct",
    "nov",
    "dec"
  ],
  "dateFormat": "{day} {month}",
  "diacriticsHint": [
    [
      "ș",
      "s"
    ],
    [
      "ț",
      "t"
    ],
    [
      "ă",
      "a"
    ]
  ],
  "profanityLists": [
    "ro",
    "en"
  ],
  "defaultCategories": [
    "klassiker.oras",
    "klassiker.tara",
    "klassiker.rau-lac",
    "klassiker.animal",
    "klassiker.planta",
    "klassiker.prenume",
    "klassiker.meserie",
    "klassiker.obiect"
  ],
  "store": {
    "playLocale": "ro",
    "headings": {
      "title": "Titlu",
      "short": "Descriere scurtă",
      "full": "Descriere completă"
    },
    "phrases": [
      "fără reclame"
    ]
  },
  "web": {
    "privacy": "confidentialitate.html",
    "terms": "termeni.html"
  }
}
$country$::jsonb);

call bj.lockdown();
