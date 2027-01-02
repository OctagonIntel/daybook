<div align="center">

<img src="public/icon-192.png" width="96" alt="Bao, the Little Dumpling mascot">

# Little Dumpling

**A calm, private calendar with a dumpling for company.**

Rate your days, keep your plans, write things down, and see how it’s all going.<br>
Works on your phone and computer, online or off.

[![Tests](https://github.com/OctagonIntel/daybook/actions/workflows/publish.yml/badge.svg?branch=main)](https://github.com/OctagonIntel/daybook/actions)

[Open the app](https://octagonintel.github.io/daybook/) · [Privacy](public/privacy.html) · [Terms](public/terms.html) · [Set up](#set-up)

<br>

<img src="docs/calendar.png" width="23%" alt="The calendar, each day marked with its rating">
<img src="docs/note.png" width="23%" alt="Notes as coloured boxes, with a checklist, a drawing and a table">
<img src="docs/bao.png" width="23%" alt="Bao’s room, with a kettle and a fish">
<img src="docs/insights.png" width="23%" alt="Insights for the last 30 days">

<sub>Sample data, not anyone’s real days.</sub>

</div>

## What’s on the table

| | |
|---|---|
| 📅 **Calendar** | One tap gives a day its colour. Events can repeat any way you like, last for days and count down; hold and drag over the calendar to make one, or drag one to another day. See a year, a month or a week, next to your Google Calendar if you connect it. Sleep, medicine and symptoms sit underneath. |
| 📝 **Notes** | Pictures, drawings, tables and tick boxes on your choice of paper and lettering, kept in folders. Put a note on a day and it shows up in the calendar. |
| 🎯 **Goals** | The long road with its stops marked, and small targets that count themselves. |
| 🍜 **Food and meals** | A weekly menu, a meal library, what’s in the cupboard and what to buy. |
| 📖 **Study and training** | A study clock with company, and a log for anything from a walk to a proper sweat. |
| 🤝 **Sharing** | Notes with their pictures, lists and plans with people you connect with, and nothing else. A quiet nudge tells you when they change something. |
| 📊 **Insights** | What your own numbers say, week by week or over the year. |
| 🌙 **Cycle** | Periods, phases and forecasts. Off until you switch it on. |
| ⏰ **Reminders** | Each event, goal and note can ring when it suits you, with an “In an hour” button for when it doesn’t. |
| 🥟 **Bao** | Chats, remembers, dresses up for your events, and sits wherever you put him down. He is not an AI. |

Anything you don’t use can be switched off in Settings.

## Private by design

- 🔒 **Yours alone.** Each account reads and changes only its own entries, plus what someone chose to share with it. Signed-out visitors get nothing.
- 🧩 **Scrambled before it’s stored.** The database tables show nothing readable.
- 🚫 **No adverts, no tracking, no cookies, no AI.**
- 💾 **Take it with you.** Download everything in one file, with a password if you like.
- 🚪 **Leave whenever you want.** Change your email, sign out a lost phone, erase everything or delete your account, all from Settings.

[`privacy.html`](public/privacy.html) says in plain words what is stored and who can see it.

## Set up

Little Dumpling is a static site. Supabase handles sign-in and stores the data, and each device keeps a copy so it opens and saves offline.

1. **Database.** Create a project at [supabase.com](https://supabase.com). Open **SQL Editor**, paste in all of [`supabase/setup.sql`](supabase/setup.sql) and run it. It is safe to run again after an update.
2. **Your login.** Go to **Authentication > Users > Add user**, enter your email and a strong password, and confirm the user automatically.
3. **Close sign-ups.** In the **Authentication** sign-in settings, turn off new user sign-ups, and raise the minimum password length for the Email provider.
4. **Connect the app.** Copy the project URL and the **publishable** key into [`public/js/config.js`](public/js/config.js), and put the same URL in the `connect-src` rule in [`public/index.html`](public/index.html). These two are safe to publish. Never use a secret or `service_role` key.
5. **Publish.** Push to GitHub, then set **Settings > Pages > Source** to **GitHub Actions**. Each push to `main` runs the tests and publishes the `public` folder. Free GitHub accounts need the repo to be public for this. To keep it private, connect it to another static host and serve `public`.
6. **Forgotten passwords.** Under **Authentication > URL Configuration**, set the site address to where you published Little Dumpling, ending in `/`. Supabase’s own email service only writes to members of your Supabase team, two an hour, so connect an email sender under **Authentication > Emails > SMTP Settings** before you invite anyone else. To show a code as well, which helps on an iPhone, add `{{ .Token }}` to the reset email.
7. **Looking after your own account.** Run all of [`supabase/reminders.sql`](supabase/reminders.sql), [`supabase/sharing.sql`](supabase/sharing.sql) and then [`supabase/account.sql`](supabase/account.sql). The last one lets people see their devices, keep a spare code, erase everything and delete their account without asking you.
8. **Phone.** Open the site, sign in, and choose **Add to Home Screen**.

Ready for company? Follow [Inviting someone](docs/inviting.md).

<details>
<summary><strong>Reminders (optional)</strong></summary>

1. In the **SQL Editor**, run all of [`supabase/reminders.sql`](supabase/reminders.sql). If you use your own project, change the project address near the end first, and the address and public key at the top of the function in step 2.
2. Under **Edge Functions**, deploy a function named `remind` with the contents of [`supabase/functions/remind/index.ts`](supabase/functions/remind/index.ts), and turn off **Verify JWT** for it. It only sends for a call carrying the database's one-time pass, holds no secrets, and only contacts the browsers' own push services.
3. In the app, open **Settings > Reminders** on each device. An iPhone needs Little Dumpling on the home screen first.

The app works out the next 30 days of reminders and hands the finished list to the database, which checks it once a minute. Message text is encrypted so only your browser can read it on the way.

</details>

<details>
<summary><strong>Google Calendar (optional)</strong></summary>

Under **Edge Functions**, deploy a function named `google` with the contents of [`supabase/functions/google/index.ts`](supabase/functions/google/index.ts), and turn off **Verify JWT** for it: it asks the database itself who is calling. If you use your own project, change the three addresses at the top first. Then each person can paste their own calendar’s secret address in **Settings > Google Calendar**. It only reads, only fetches that one kind of Google link, keeps nothing and holds no secrets (`tests/google.test.mjs`).

</details>

<details>
<summary><strong>Sharing (optional)</strong></summary>

In the **SQL Editor**, run all of [`supabase/sharing.sql`](supabase/sharing.sql). Each person needs their own login, made by you: see [Inviting someone](docs/inviting.md). Sign-ups stay closed. Two people connect with a code that works once within a day, and the person who made it confirms. After that, notes, lists and plans are shared one by one. Shared things live in their own private area of the database, reached only through functions that check who is asking; nobody's own records are opened up (`tests/sharing.test.mjs`).

</details>

## Under the lid

<details>
<summary><strong>Security and the encryption key</strong></summary>

[`public/privacy.html`](public/privacy.html) says in plain words what is stored and who can see it. [`public/terms.html`](public/terms.html) holds the terms of use.

What people write is scrambled before it is stored, so the tables show nothing readable. The key, named `daybook`, sits in Supabase Vault. **Never delete it: without it nobody's entries can be read again**, and a project restored somewhere else needs the same key. Whoever runs the project can still unlock entries, but should only do it when there is no other way:

```sql
select * from sealed.look('<user id>', 'why this is needed');  -- each use is written down in sealed.looks
```

- Each account can only read and change its own rows, plus what someone chose to share with it, signed-out visitors get nothing, and nobody can delete rows through the app (`tests/database.test.mjs`).
- The page only runs its own scripts, never builds HTML from text, and refuses to run inside another site.
- Deleted things wait in **Settings > Account > Recently deleted** until you empty it.
- Keep sign-ups closed in Supabase, and use two-step sign-in on your Supabase and GitHub accounts: whoever controls those controls the app.
- **Two-step sign-in** is in **Settings > Account**. The database enforces it through `sealed.me()` in `setup.sql`, so after updating, run `setup.sql`, `reminders.sql`, `sharing.sql` and `account.sql` again, in that order. Turning it on gives a spare code that works once if the authenticator app is lost. Someone without one needs you to remove the app from their user in Supabase, under **Authentication > Users**.
- Deleting an account or erasing everything asks for the password again, and a code if two-step sign-in is on. The database checks that this happened in the last ten minutes (`supabase/account.sql`, `tests/account.test.mjs`).
- Photos in notes are made smaller on the device before they’re saved, without the place and time hidden in them. They’re stored scrambled, like everything else.

</details>

<details>
<summary><strong>Backups</strong></summary>

Supabase may pause free projects that go unused, and its free plan may not include backups. **Settings > Account > Download** in the app saves everything to a file, with a password if you like, and **Restore a copy** brings it back.

</details>

<details>
<summary><strong>Bao</strong></summary>

Bao is not an AI. [`public/js/talk.js`](public/js/talk.js) matches words to a fixed list of requests, questions and replies, and `modules/chat.js` looks things up and makes the changes. To teach him something, add a pattern and some lines there. What you type stays in the app.

His room fills up as you use the app. What he owns is counted from your records each time, so nothing can be lost; only where you put things is saved. Things to chat about live in `public/js/smalltalk.js`: each question has its own answers, and there is no AI.

He remembers clear statements about you ("I love mangoes", "my cat is called Miso") as ordinary records in your own account. `modules/memory-read.js` decides what counts, the **About you** tab shows all of it, and erasing something empties the record as well as hiding it. The whole feature can be switched off in Settings.

Bao is drawn in `public/js/bao-art.js`. The app icons and the pictures in `public/notes` are made from the same drawing, so after changing him run `node tools/pictures.mjs "<path to Chrome or Edge>"`. What each kind of reminder shows, and its buttons, is set at the bottom of `public/sw.js`.

</details>

<details>
<summary><strong>Meals and cycle</strong></summary>

The library (`modules/recipes.js`) holds meals with ingredients and steps, and `modules/starters.js` has simple ones to begin with. **Plan my week** (`modules/meal-plan.js`) fills empty slots by adding up what is at home, what you rate well and what you had recently.

**Cycle** (periods, phases, symptoms, forecasts) is off for everyone until they switch it on in Settings > Features. The sums and their sources are in `public/js/cycle-math.js`. Forecasts are estimates, not birth control or medical advice.

</details>

<details>
<summary><strong>Food data</strong></summary>

`public/foods.json` comes from [USDA FoodData Central](https://fdc.nal.usda.gov/) (public domain) and is searched on the device. Barcode lookups send only the number to [Open Food Facts](https://world.openfoodfacts.org/) (Open Database License).

</details>

<details>
<summary><strong>How modules work together</strong></summary>

Each file in `public/js/modules` registers one module. They never call each other directly:

- **Signals** are things a module can count per day, such as plans completed or meals made. Goals can target any signal, and Insights compares it with your day ratings.
- **Measures** are amounts per day, such as kcal eaten. Insights compares higher and lower days.
- **Actions** are things a module can be asked to do. Ticking a meal calls `food.meal`, which logs its kcal and takes its ingredients off what's at home.
- **Insights** are suggestions for what to do next, with a button that acts on them.
- **Reports** are a module's own chapter on the Insights page, for whichever time span is showing.

To add one, create a file there, call `register({ id, name, about, signals, measures, actions, insights, report, marks, day, brief, urgent, view })`, import it in `public/js/app.js` and list it in `public/sw.js`.

</details>

<details>
<summary><strong>Work on it</strong></summary>

```
npm install
npm test        # checks the database rules on a local Postgres, reminders, the study clock and what Bao understands
npm run dev     # the app with a throwaway database at http://localhost:8421 (test@example.com and friend@example.com, password test)
```

</details>

## Ownership

© 2027 OctagonIntel. All rights reserved. The code is public so the app can be hosted from here, but it is not open source: see [`LICENSE`](LICENSE). Ask before using any of it, including setting up your own copy.
