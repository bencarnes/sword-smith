# Review file format

A review file holds the findings of someone who reviewed a Bible in USFM. This page is for people who write other tools that read or make these files. [Requirements.md](Requirements.md#18-reviews) says what SwordSmith does with them.

A review file is JSON in UTF-8, and its name ends in `.usfmrev`. Put it in the same folder as the USFM files. It names no files or folders, so it can be shared by copying it into someone else's copy of the folder.

```json
{
  "version": 1,
  "findings": [
    {
      "id": "6f1c2a9e",
      "book": "GEN",
      "chapter": "1",
      "verse": "3",
      "type": "spelling",
      "resolved": false,
      "comments": [
        {
          "text": "Should this be capitalized?",
          "author": "Ruth",
          "date": "2026-12-31T09:30:00Z"
        }
      ],
      "fix": {
        "current": "the spirit of God",
        "proposed": "the Spirit of God"
      }
    }
  ]
}
```

## The schema

[usfmrev.schema.json](app/frontend/src/components/review/usfmrev.schema.json) describes the format as a [JSON Schema](https://json-schema.org), with an explanation of every field. "Export schema" in SwordSmith's review panel saves a copy.

Editors such as VS Code can use it to explain fields, complete them and point out mistakes. Put the schema next to the review file, and start the review file like this:

```json
{
  "$schema": "./usfmrev.schema.json",
  "version": 1,
  "findings": []
}
```

VS Code must also be told that `.usfmrev` files are JSON: click the language name at the bottom right of its window and choose "JSON".

Tools that make review files can check them with any JSON Schema validator. The schema cannot check that all ids are different.

## The file

| Field | Required | Meaning |
|-------|----------|---------|
| `$schema` | no | Where to find the schema of the format, for editors that check the file. SwordSmith keeps it but does not use it. |
| `version` | yes | Version of the format, now `1`. SwordSmith refuses files with a higher version than it knows. |
| `findings` | yes | List of findings, in any order. |

## A finding

| Field | Required | Meaning |
|-------|----------|---------|
| `id` | yes | Any text that no other finding in the file has. |
| `book` | no | Book code, as after `\id`. |
| `chapter` | no | Chapter, as after `\c`. Needs a `book`. |
| `verse` | no | Verse, as after `\v`. Needs a `chapter`. |
| `type` | no | A code for the kind of finding. There is no fixed list. Upper and lower case count as the same. |
| `resolved` | no | `true` or `false`. Missing means `false`. |
| `comments` | no | List of comments. The first one describes the finding. |
| `fix` | no | A change that the finding proposes. |

The place decides what a finding is about: a verse, a chapter, a book or, without a `book`, the whole Bible. Chapters and verses are text rather than numbers, because USFM has verses such as `3a` and `1-2`.

A comment has a `text` and, if known, an `author` and a `date` in ISO 8601 form.

A fix has two required fields. `current` is the text as it is now, and must not be empty. `proposed` is the text to replace it with. It is empty if the text should be removed. A fix belongs on a finding about a verse. SwordSmith keeps a fix on another finding, but cannot apply it. It looks for exactly the `current` text, including markers and upper and lower case, between the `\v` of the verse and the next verse or chapter.

## Rules for reading and writing

- Leave out optional fields that have no value. Empty text is refused, except in the `text` of a comment and in `proposed`.
- SwordSmith refuses files with fields that are not listed here, because saving would lose them.
- SwordSmith writes the fields in the order shown above, indented by two spaces, so that version control shows small changes.
- SwordSmith leaves out comments without text when it saves.
