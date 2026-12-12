-- Poland (pl): the country's registry row, the content of
-- packages/game-core/src/languages/pl.json. Generated: node scripts/gen-countries.mjs --sql pl
-- (supabase/tests/countries.test.ts fails when the two differ; a changed JSON needs a new migration).

select bj.register_language($country$
{
  "code": "pl",
  "order": 3,
  "enabled": true,
  "flag": "🇵🇱",
  "name": "Polska",
  "nameEn": "Poland",
  "names": {
    "sv": "Polen",
    "ro": "Polonia"
  },
  "uiLanguage": "pl",
  "locale": "pl-PL",
  "timeZone": "Europe/Warsaw",
  "utcOffsetMinutes": 60,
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
    "K",
    "L",
    "M",
    "N",
    "O",
    "P",
    "R",
    "S",
    "T",
    "U",
    "W",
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
    "the"
  ],
  "firstLetterArticle": "either",
  "monthsShort": [
    "sty",
    "lut",
    "mar",
    "kwi",
    "maj",
    "cze",
    "lip",
    "sie",
    "wrz",
    "paź",
    "lis",
    "gru"
  ],
  "dateFormat": "{day} {month}",
  "diacriticsHint": [
    [
      "ł",
      "l"
    ],
    [
      "ż",
      "z"
    ],
    [
      "ś",
      "s"
    ]
  ],
  "profanityLists": [
    "pl",
    "en"
  ],
  "defaultCategories": [
    "klassiker.panstwo",
    "klassiker.miasto",
    "klassiker.imie",
    "klassiker.zwierze",
    "klassiker.roslina",
    "klassiker.rzecz",
    "klassiker.zawod",
    "klassiker.rzeka"
  ],
  "store": {
    "playLocale": "pl-PL",
    "headings": {
      "title": "Tytuł",
      "short": "Krótki opis",
      "full": "Pełny opis"
    },
    "phrases": [
      "bez reklam"
    ]
  },
  "web": {
    "privacy": "prywatnosc.html",
    "terms": "warunki.html"
  }
}
$country$::jsonb);

call bj.lockdown();
