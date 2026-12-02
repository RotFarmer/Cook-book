# Albanian seasonal produce

`albania-seasonal-produce.json` lists the fruits, vegetables, tubers and roots that are grown or
gathered wild in Albania, month by month. Nothing that is only imported is included.
`albania-seasonal-produce.schema.json` is its JSON Schema (draft 2020-12).

The app does not use this data yet.

## Shape

```jsonc
{
  "meta": {
    "version": 1,
    "updated": "2026-12-02",
    "availability_types": { "peak_harvest": "…", "storage": "…", "wild_foraged": "…", "early_greenhouse": "…" },
    "notes": ["…"],                  // how to read the flags and regions
    "changes_from_source": ["…"],    // every change made to the original calendar, with the reason
    "open_questions": ["…"]          // points left as written that a source disagrees with
  },
  "produce": {                       // catalogue: one entry per crop, facts that do not change by month
    "potato": {
      "id": "potato", "english_name": "Potato", "albanian_name": "patate", "category": "tuber_root",
      "key_regions": ["Korçë", "Fier", "Divjakë", "Elbasan", "Kukës", "Dibër"],
      "months_available": [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12]
    }
  },
  "months": {                        // january … december
    "january": {
      "month": 1, "name": "January",
      "fruits": [ /* entries */ ], "vegetables": [ /* entries */ ], "tubers_and_roots": [ /* entries */ ]
    }
  }
}
```

Each month entry carries everything needed to show it, so a month can be drawn without looking
anything up:

| Field | Meaning |
|---|---|
| `id` | Key into `produce`. |
| `english_name`, `albanian_name` | Albanian names are in the singular dictionary form. |
| `category` | `fruit`, `vegetable` or `tuber_root`; always matches the list it sits in. |
| `availability_type` | `peak_harvest` (fresh from the field or orchard), `storage` (Albanian, kept in cold or cellar storage, including dried onions and garlic), `wild_foraged` (gathered wild), `early_greenhouse` (Albanian greenhouses or tunnels ahead of the field season). Can change from month to month for the same crop. |
| `import_overlap_warning` | `true` when shops commonly add imported stock of this crop in this month, so a shop item may not be Albanian. A guide from the domestic season and trade evidence, not a measurement. |
| `key_regions` | Notable Albanian growing areas. Empty means grown widely in small amounts, or no reliable regional source. |
| `note` | Optional qualifier from the calendar, e.g. "late oranges", "highland harvest begins in Korçë and Kukës". |

## Checking the file

```
python3 tools/validate-seasonal.py data/albania-seasonal-produce.json data/albania-seasonal-produce.schema.json
```

This runs the schema, then checks what a schema cannot: that each entry matches its catalogue entry,
that no crop is listed twice in a month, that `months_available` matches the months, and that no
import-only crop has crept in.
