# Contribute to Lantern

Bug fixes, ideas and better words are all welcome. Every change reaches `main` through a pull request, which the owner reviews and merges.

## Before you start

- For a small fix, open a pull request straight away.
- For a new feature or a change to the database, [open an issue](https://github.com/atharv2802/lantern/issues) first, so that you don't build something that won't fit. Lantern is for one household of two people and stays small on purpose.
- To report a security problem, use [a private report](https://github.com/atharv2802/lantern/security/advisories/new). Don't open a public issue.

## Run it on your computer

You need Node 24 and Chrome. You don't need a Supabase or Cloudflare account, or a phone.

1. Fork the repository on GitHub, then clone your fork.

   ```sh
   git clone https://github.com/YOUR-USERNAME/lantern.git
   cd lantern
   npm ci
   ```

2. Start the app, then open the address it prints.

   ```sh
   npm run dev
   ```

The app opens with a made-up household, kept in your browser. To see the other person's side, tap the faces at the top and choose **Switch to Mira**. Or open a second window and be both.

## Make your change

1. Create a branch.

   ```sh
   git switch -c short-name-for-your-change
   ```

2. Make one change per pull request. Leave unrelated code as it is.
3. Add or update a test when you change how something works.
4. Format the files you changed with `npx prettier --write path/to/file`.
5. Run the same checks as GitHub.

   ```sh
   npm run format
   npm test
   npm run build
   npm run test:ui
   ```

| To change                             | Look in                             |
| ------------------------------------- | ----------------------------------- |
| Pages and forms                       | `src/main.tsx` and `src/forms.tsx`  |
| The whale, the sky and the town       | `src/Scene.tsx` and `src/scene.css` |
| How two names count as one wish       | `src/names.ts`                      |
| Notifications                         | `supabase/functions/lantern-news/`  |
| Who can open a photo                  | `functions/photos/`                 |
| Tables and who can read or write them | `supabase/migrations/`              |
| The made-up household                 | `src/practice.ts`                   |

For a database change, add a new file to `supabase/migrations/`. Never edit an existing one, because it has already run on real households. Never run `supabase db push` or `supabase config push` from this folder, because the project is shared with [Tandem](https://github.com/atharv2802/tandem).

## Keep private data out

This repository is public, and so is its history.

- Use made-up names, places and notes in code, tests and screenshots.
- Never add a real photo, password or key.

## Open a pull request

1. Push your branch to your fork, then open a pull request against `main`.
2. Say what changed and why. Add a screenshot if the change is visible.
3. Wait for the owner to start the tests. GitHub holds them for approval on pull requests from forks.
4. Fix any failing check, and reply to the review comments.

GitHub runs these checks:

- `quality` checks formatting, and stops new libraries with a known security problem.
- `backend` tests the database and the photo rules, then checks types and the build.
- `browser` uses the app in Chrome.
- `security` looks for security mistakes in the code with CodeQL.

The owner merges a pull request once the checks pass and the review is approved. Your commits become one commit on `main`. The owner then approves publishing the website, so a merged change may take a while to appear. Database changes are always applied by hand.

By contributing, you agree that your work is shared under the [MIT license](LICENSE).
