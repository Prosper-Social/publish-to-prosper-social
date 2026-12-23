# Publish Markdown to Prosper Social

GitHub Action that sends your Markdown files to [Prosper Social](https://prosper-social.com) as article drafts. Write in your repository, then publish to your readers and newsletter subscribers from Prosper Social.

Nothing is published automatically: you review each draft and publish it yourself.

## Setup

1. In Prosper Social, open **Studio › API** and create a key with the **Brouillons seulement** (drafts only) choice. This key can only create drafts: it cannot read your data or publish anything.
2. In your GitHub repository, open **Settings › Secrets and variables › Actions** and add the key as `PROSPER_SOCIAL_API_KEY`.
3. Add this file to your repository, as `.github/workflows/prosper-social.yml`:

```yaml
name: Send new articles to Prosper Social
on:
  push:
    branches: [main]
    paths: ['articles/**.md']

permissions:
  contents: read

jobs:
  drafts:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
        with:
          fetch-depth: 0
      - id: new
        env:
          BEFORE: ${{ github.event.before }}
        run: |
          {
            echo 'files<<END_OF_FILES'
            git -c core.quotePath=false diff --name-only --diff-filter=A "$BEFORE" "$GITHUB_SHA" -- 'articles/*.md'
            echo 'END_OF_FILES'
          } >> "$GITHUB_OUTPUT"
      - uses: Prosper-Social/publish-to-prosper-social@v1
        with:
          api-key: ${{ secrets.PROSPER_SOCIAL_API_KEY }}
          files: ${{ steps.new.outputs.files }}
```

Each Markdown file added to the `articles` folder becomes a draft. Later changes to the same file are not sent, so you never get duplicates.

## Your articles

```markdown
---
title: How I grew my newsletter
subtitle: Three things that worked
tags: [newsletter, creators]
category: Business
---

Your text, with **bold**, lists, links and headings.
```

Every property is optional. Without `title`, the first heading is used, then the file name. `description` works like `subtitle`.

Images with an `https` address are kept. Images stored in the repository are not sent: the action tells you how many were skipped, so you can add them in Prosper Social.

## Inputs and output

| Input | Required | Description |
| --- | --- | --- |
| `api-key` | Yes | Your key, from a secret |
| `files` | Yes | Markdown files to send, one path per line |
| `category` | No | Category used when a file does not set its own |

The `drafts` output is a JSON list of the drafts created, each with `file`, `id` and `title`.

Limits: 10 drafts per minute, 100 per day, 100,000 characters per article.

## Links

- [Prosper Social](https://prosper-social.com): publish articles, newsletters and podcasts, and earn from your audience
- [API documentation](https://hub.prosper-social.com/createurs/api-et-integrations/documentation) (in French)
- [OpenAPI specification](https://github.com/Prosper-Social/prosper-social-openapi)
- [All integrations](https://hub.prosper-social.com/integrations)

## License

[MIT](LICENSE)
