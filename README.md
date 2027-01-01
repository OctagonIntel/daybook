# Daybook

A personal calendar that works on your phone and computer. Rate each day to build a heat map, follow long-term goals step by step, plan things to do and meals, track food and training, and see how it’s all going. A dumpling called Bao keeps you company: he walks to the page you're on, reacts to what you log and celebrates steps finished on time (`public/js/pal.js`).

It is a static site. Supabase handles sign-in and stores the data, and each device keeps a copy so it opens and saves offline.

## Set up

1. **Database.** Create a project at [supabase.com](https://supabase.com). Open **SQL Editor**, paste in all of [`supabase/setup.sql`](supabase/setup.sql) and run it. It is safe to run again after an update.
2. **Your login.** Go to **Authentication > Users > Add user**, enter your email and a strong password, and confirm the user automatically.
3. **Close sign-ups.** In the **Authentication** sign-in settings, turn off new user sign-ups, and raise the minimum password length for the Email provider.
4. **Connect the app.** Copy the project URL and the **publishable** key into [`public/js/config.js`](public/js/config.js), and put the same URL in the `connect-src` rule in [`public/index.html`](public/index.html). These two are safe to publish. Never use a secret or `service_role` key.
5. **Publish.** Push to GitHub, then set **Settings > Pages > Source** to **GitHub Actions**. Each push to `main` runs the tests and publishes the `public` folder. Free GitHub accounts need the repo to be public for this. To keep it private, connect it to another static host and serve `public`.
6. **Phone.** Open the site, sign in, and choose **Add to Home Screen**.

### Reminders (optional)

1. In the **SQL Editor**, run all of [`supabase/reminders.sql`](supabase/reminders.sql). If you use your own project, change the project address near the end first, and the address and public key at the top of the function in step 2.
2. Under **Edge Functions**, deploy a function named `remind` with the contents of [`supabase/functions/remind/index.ts`](supabase/functions/remind/index.ts), and turn off **Verify JWT** for it. It only sends for a call carrying the database's one-time pass, holds no secrets, and only contacts the browsers' own push services.
3. In the app, open **Settings > Reminders** on each device. An iPhone needs Daybook on the home screen first.

The app works out the next 30 days of reminders and hands the finished list to the database, which checks it once a minute. Message text is encrypted so only your browser can read it on the way.

### Sharing (optional)

In the **SQL Editor**, run all of [`supabase/sharing.sql`](supabase/sharing.sql). Each person needs their own login, made by you as in step 2 above, so sign-ups stay closed. Two people connect with a code that works once within a day, and the person who made it confirms. After that, notes and lists are shared one by one. Shared things live in their own private area of the database, reached only through functions that check who is asking; nobody's own records are opened up (`tests/sharing.test.mjs`).

## Bao

Bao is not an AI. [`public/js/talk.js`](public/js/talk.js) matches words to a fixed list of requests, questions and replies, and `modules/chat.js` looks things up and makes the changes. To teach him something, add a pattern and some lines there. What you type stays in the app.

His room fills up as you use the app. What he owns is counted from your records each time, so nothing can be lost; only where you put things is saved. Things to chat about live in `public/js/smalltalk.js`: each question has its own answers, and there is no AI.

He remembers clear statements about you ("I love mangoes", "my cat is called Miso") as ordinary records in your own account. `modules/memory-read.js` decides what counts, the **About you** tab shows all of it, and erasing something empties the record as well as hiding it. The whole feature can be switched off in Settings.

## Meals

The library (`modules/recipes.js`) holds meals with ingredients and steps, and `modules/starters.js` has simple ones to begin with. **Plan my week** (`modules/meal-plan.js`) fills empty slots by adding up what is at home, what you rate well and what you had recently.

**Cycle** (periods, phases, symptoms, forecasts) is off for everyone until they switch it on in Settings > Features. The sums and their sources are in `public/js/cycle-math.js`. Forecasts are estimates, not birth control or medical advice.

## Privacy and security

[`public/privacy.html`](public/privacy.html) says in plain words what is stored and who can see it. [`public/terms.html`](public/terms.html) holds the terms of use.

What people write is scrambled before it is stored, so the tables show nothing readable. The key, named `daybook`, sits in Supabase Vault. **Never delete it: without it nobody's entries can be read again**, and a project restored somewhere else needs the same key. Whoever runs the project can still unlock entries, but should only do it when there is no other way:

```sql
select * from sealed.look('<user id>', 'why this is needed');  -- each use is written down in sealed.looks
```


- Each account can only read and change its own rows, plus what someone chose to share with it, signed-out visitors get nothing, and nobody can delete rows through the app (`tests/database.test.mjs`).
- The page only runs its own scripts, never builds HTML from text, and refuses to run inside another site.
- Deleted things wait in **Settings > Data and account > Recently deleted** until you empty it.
- Keep sign-ups closed in Supabase, and use two-step sign-in on your Supabase and GitHub accounts: whoever controls those controls the app.

## Food data

`public/foods.json` comes from [USDA FoodData Central](https://fdc.nal.usda.gov/) (public domain) and is searched on the device. Barcode lookups send only the number to [Open Food Facts](https://world.openfoodfacts.org/) (Open Database License).

## Backups

Supabase may pause free projects that go unused, and its free plan may not include backups. **Settings > Download a copy** in the app saves everything to a file, with a password if you like, and **Restore a copy** brings it back.

## How modules work together

Each file in `public/js/modules` registers one module. They never call each other directly:

- **Signals** are things a module can count per day, such as plans completed or meals made. Goals can target any signal, and Insights compares it with your day ratings.
- **Measures** are amounts per day, such as kcal eaten. Insights compares higher and lower days.
- **Actions** are things a module can be asked to do. Ticking a meal calls `food.meal`, which logs its kcal and takes its ingredients off what's at home.
- **Insights** are suggestions for what to do next, with a button that acts on them.
- **Reports** are a module's own chapter on the Insights page, for whichever time span is showing.

To add one, create a file there, call `register({ id, name, about, signals, measures, actions, insights, report, marks, day, brief, urgent, view })`, import it in `public/js/app.js` and list it in `public/sw.js`.

## Work on it

```
npm install
npm test        # checks the database rules on a local Postgres, reminders, the study clock and what Bao understands
npm run dev     # the app with a throwaway database at http://localhost:8421 (test@example.com and friend@example.com, password test)
```

## Bao, icons and notification pictures

Bao is drawn in `public/js/bao-art.js`. The app icons and the pictures in `public/notes` are made from the same drawing, so after changing him run `node tools/pictures.mjs "<path to Chrome or Edge>"`. What each kind of reminder shows, and its buttons, is set at the bottom of `public/sw.js`.

## Ownership

© 2027 OctagonIntel. All rights reserved. The code is public so the app can be hosted from here, but it is not open source: see [`LICENSE`](LICENSE). Ask before using any of it, including setting up your own copy.
