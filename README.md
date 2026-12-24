# Lantern 🏮

One shared list for two. Cafés to try, films to watch, places to go, things to buy. Paste a name, and it goes up in the sky as a lantern.

A sprout and a bunny live on the back of a sleepy whale. A lantern has the colour of the person who wished for it. When you both want the same thing, it turns gold. When you have done it, it floats down and becomes a building in your town.

**[Try the demo](https://lantern-9tn.pages.dev/demo/)** with a made-up household. Open it in two windows to be both people.

![A sleepy whale carries a small town and two creatures at sunset, with a lantern for every wish, above the list of what they both want](docs/overview.png)

## How it works

- **Add a wish** by its name. A name is all it needs, never a link.
- **The same wish twice is one wish.** `Mango Tree Café`, `mango  tree cafe` and `MANGO-TREE CAFE` are one place, so the second person to add it says "me too". If a name is only close, as in `Mango Tre Cafe`, Lantern asks.
- **What shall we do tonight?** picks a café or a film. What you both want comes first.
- **Pick a day** for a wish. The pair count down to it, both phones hear about it that morning, and once the day has passed Lantern asks if you did it.
- **A line to remember.** Add one when you tick something off, and tap its building to read it again. **Again!** hangs up a new lantern for a place you loved.
- **A photo**, if you like, for anything you have done. Your phone shrinks it and removes the hidden location first. It is private to the two of you, and hangs on a string of lights under your town.
- **A gentle nudge.** On the first weekend of a month, Lantern brings up one thing you have both wanted for two months or more.
- **Were you both there?** Lantern shares its sign-in and database with [Tandem](https://tandem-31s.pages.dev/demo/), an expense tracker. If a payment there has the name of a wish, Lantern asks once whether to tick it off.
- **Notifications** tell the other person when you add, join, pick or tick off a wish. On an iPhone, add Lantern to the Home Screen first.

## Run it

```sh
npm install
npm run dev            # the made-up household, without an account
npm test               # the database rules, in a throwaway database
npm run test:ui        # the app, in Chrome
```

## Host it

Lantern is a second set of tables inside Tandem's Supabase project, so host Tandem first.

1. Run the files in `supabase/migrations` on that project, in order, for example with `supabase db query --remote=<project> --file …`. **Never run `db push` or `config push` from this folder.** The migration history and the sign-in settings belong to Tandem.
2. Copy `.env.example` to `.env.production.local`, with the same address and publishable key as Tandem.
3. For notifications, run `npx web-push generate-vapid-keys --json`. Save the whole answer as the Edge Function secret `LANTERN_PUSH_KEYS`, and only the public key as `VITE_PUSH_KEY`.
4. Set your own address as `site` in `supabase/functions/lantern-news/index.ts`, then `supabase functions deploy lantern-news`.
5. For the morning reminders, turn on the `pg_cron` and `pg_net` extensions in Supabase, and run this once with your own project address. It is 9 in the morning in India.

   ```sql
   select cron.schedule('lantern-morning', '30 3 * * *', $$
     select lantern.morning();
     select net.http_post('https://<project>.supabase.co/functions/v1/lantern-news');
   $$);
   ```

6. For photos, turn on R2 in Cloudflare and run `npx wrangler r2 bucket create lantern-photos`. Keep the bucket private. Then give the site its database, with the same two values as in step 2:

   ```sh
   npx wrangler pages secret put SUPABASE_URL
   npx wrangler pages secret put SUPABASE_PUBLISHABLE_KEY
   ```

7. `npm run build`, then `npx wrangler pages deploy`. The function in `functions/photos` guards the photos, so the site needs Cloudflare Pages.

## Publish it

[GitHub Actions](.github/workflows/ci.yml) publishes this repository's own site:

1. A change reaches `main`, and every check passes.
2. The run compares `main` with the last published version. It skips publishing when the website is unchanged, and warns when files in `supabase/` changed. Apply those by hand first.
3. The owner opens the run and approves the `production` step. The site is then built, published and checked.

To publish the current `main` again, choose **Run workflow** on the CI/CD page. To undo a release, roll back to an earlier deployment in the Cloudflare dashboard.

The `production` environment on GitHub accepts only `main`. It holds the three `VITE_` values as variables, and `CLOUDFLARE_API_TOKEN` and `CLOUDFLARE_ACCOUNT_ID` as secrets. The token needs the Cloudflare Pages edit permission. GitHub has no key to Supabase or to the photos.

## Contribute

Lantern is open source, and ideas and fixes are welcome. Fork it, make your change on a branch, and open a pull request. The owner reviews every pull request, and only the owner can merge one. You can run the whole app with a made-up household, without an account. [Read the contributing guide](CONTRIBUTING.md) to get started.

## License

[MIT](LICENSE)
