# Lantern 🏮

One shared list for two. Cafés to try, films to watch, places to go, things to buy. Paste a name, and it goes up in the sky as a lantern.

A sprout and a bunny live on the back of a sleepy whale. A lantern has the colour of the person who wished for it. When you both want the same thing, it turns gold. When you have done it, it floats down and becomes a building in your town.

**[Try the demo](https://lantern-9tn.pages.dev/demo/)** with a made-up household. Open it in two windows to be both people.

![A sleepy whale carries a small town and two creatures under a night sky, with a lantern for every wish, above the list of what they both want](docs/overview.png)

## How it works

- **Add a wish** by its name. A name is all it needs, never a link.
- **The same wish twice is one wish.** `Mango Tree Café`, `mango  tree cafe` and `MANGO-TREE CAFE` are one place, so the second person to add it says "me too". If a name is only close, as in `Mango Tre Cafe`, Lantern asks.
- **What shall we do tonight?** picks a café or a film. What you both want comes first.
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

1. Run `supabase/migrations/202612230001_lantern.sql` on that project, for example with `supabase db query --remote=<project> --file …`. **Never run `db push` or `config push` from this folder.** The migration history and the sign-in settings belong to Tandem.
2. Copy `.env.example` to `.env.production.local`, with the same address and publishable key as Tandem.
3. For notifications, run `npx web-push generate-vapid-keys --json`. Save the whole answer as the Edge Function secret `LANTERN_PUSH_KEYS`, and only the public key as `VITE_PUSH_KEY`.
4. Set your own address as `site` in `supabase/functions/lantern-news/index.ts`, then `supabase functions deploy lantern-news`.
5. `npm run build`, and publish `dist` on any static host.

## License

[MIT](LICENSE)
