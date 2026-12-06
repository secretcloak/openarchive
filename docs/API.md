# OpenArchive public API (v1)

A read-only JSON API for published library items (FR-28). No key is needed. Responses allow cross-origin requests (`Access-Control-Allow-Origin: *`), and each IP may make **120 requests per minute**; over the limit you get `429` with a `Retry-After` header.

Errors use [RFC 9457 problem details](https://www.rfc-editor.org/rfc/rfc9457) with `Content-Type: application/problem+json`:

```json
{ "type": "about:blank", "title": "Not Found", "status": 404, "detail": "No published item with this id.", "instance": "/api/v1/items/nope" }
```

## `GET /api/v1/items`

Searches and lists published items. Takes the same parameters as the search page, so any search URL on the site works here too.

| Parameter | Meaning |
| --- | --- |
| `q` | Keywords. Supports `"exact phrases"`, `-excluded` words and `OR`. Small typos are forgiven. |
| `type` | `texts`, `audio`, `video`, `images` or `software` |
| `language` | Language code, for example `en`, `ur`, `fr` |
| `license` | Licence id, for example `public-domain`, `cc0-1.0`, `cc-by-4.0`, `mit` |
| `tag` | One tag, for example `poetry` |
| `year_from`, `year_to` | Year range (inclusive) |
| `sort` | `relevance` (default with `q`), `newest` (default otherwise), `oldest`, `views`, `title` |
| `page` | Page number, from 1 |
| `limit` | Items per page, 1 to 100 (default 24) |

Example: `GET /api/v1/items?q=sonnet&type=texts&limit=2`

```json
{
  "data": [
    {
      "id": "sonnet-18-shall-i-compare-thee-to-a-summers-day-1a2b3c",
      "title": "Sonnet 18: Shall I compare thee to a summer’s day?",
      "creator": "William Shakespeare",
      "type": "texts",
      "year": 1609,
      "license": { "id": "public-domain", "name": "Public Domain", "url": "https://creativecommons.org/publicdomain/mark/1.0/" },
      "mime": "text/plain",
      "views": 412,
      "downloads": 69,
      "uploader": "admin",
      "published_at": "2026-11-27T09:00:00.000Z",
      "url": "https://your-domain/items/sonnet-18-shall-i-compare-thee-to-a-summers-day-1a2b3c",
      "download_url": "https://your-domain/items/sonnet-18-shall-i-compare-thee-to-a-summers-day-1a2b3c/download"
    }
  ],
  "meta": { "total": 1, "page": 1, "pages": 1, "limit": 2 },
  "links": { "self": "https://your-domain/api/v1/items?q=sonnet&type=texts&limit=2" }
}
```

`links.next` and `links.prev` appear when there are more pages.

## `GET /api/v1/items/{id}`

One published item. Adds `description`, `language`, `tags`, `sha256` (the file's fingerprint) and `size_bytes` to the fields above. Pending or rejected items return `404`.

To check a download, compare its SHA-256 with `sha256`:

```bash
curl -sL "$download_url" | sha256sum
```
