-- Hungary (hu): the country's registry row, the content of
-- packages/game-core/src/languages/hu.json. Generated: node scripts/gen-countries.mjs --sql hu
-- (supabase/tests/countries.test.ts fails when the two differ; a changed JSON needs a new migration).

select bj.register_language($country$
{
  "code": "hu",
  "order": 6,
  "enabled": true,
  "flag": "🇭🇺",
  "name": "Magyarország",
  "nameEn": "Hungary",
  "names": {
    "sv": "Ungern",
    "ro": "Ungaria"
  },
  "uiLanguage": "hu",
  "locale": "hu-HU",
  "timeZone": "Europe/Budapest",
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
    "a",
    "az",
    "egy",
    "the"
  ],
  "firstLetterArticle": "either",
  "monthsShort": [
    "jan.",
    "febr.",
    "márc.",
    "ápr.",
    "máj.",
    "jún.",
    "júl.",
    "aug.",
    "szept.",
    "okt.",
    "nov.",
    "dec."
  ],
  "dateFormat": "{month} {day}.",
  "diacriticsHint": [
    [
      "á",
      "a"
    ],
    [
      "é",
      "e"
    ],
    [
      "ö",
      "o"
    ],
    [
      "ő",
      "o"
    ],
    [
      "ü",
      "u"
    ],
    [
      "ű",
      "u"
    ]
  ],
  "profanityLists": [
    "hu",
    "en"
  ],
  "defaultCategories": [
    "klassiker.orszag",
    "klassiker.varos",
    "klassiker.fiu",
    "klassiker.lany",
    "klassiker.allat",
    "klassiker.noveny",
    "klassiker.targy",
    "klassiker.foglalkozas"
  ],
  "store": {
    "playLocale": "hu-HU",
    "headings": {
      "title": "Cím",
      "short": "Rövid leírás",
      "full": "Teljes leírás"
    },
    "phrases": [
      "reklámok nélkül"
    ]
  },
  "web": {
    "privacy": "adatvedelem.html",
    "terms": "feltetelek.html"
  }
}
$country$::jsonb);

call bj.lockdown();
