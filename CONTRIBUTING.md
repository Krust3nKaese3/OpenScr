# Contributing

OpenScr is a public repository. Pull requests are welcome, including from people outside the usual group.

## Setup

```bash
npm ci
npm test
npm run typecheck
```

`npm test` should exit 0. Please run both commands before you open a PR.

## Pull requests

- Branch from `main`. Do not use or push `roh*` branches.
- Keep the change focused. One concern per PR is easier to review.
- User-facing strings in the app are usually German. Match the style of the surrounding code.
- Do not bump `android.versionCode`, change store listing text, or add secrets (tokens, keystores, service-account JSON). Version and Play uploads are handled separately; see [docs/PLAY_STORE.md](docs/PLAY_STORE.md).
- Do not commit `.apk`, `.aab`, or credential files.
- Mini-apps (Werwolf, Song raten, Imposter Dance, add-ons) live in their own repositories.

## Questions

If something needs a product decision (a store release, a new native permission, iOS review), mention it in the PR and leave it unimplemented until the maintainer agrees.
