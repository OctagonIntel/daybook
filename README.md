# Daybook

A personal calendar that works on your phone and computer. Rate each day to build a heat map, plan things to do and meals, set goals, and see what your better days have in common.

It is a static site. Supabase handles sign-in and stores the data, and each device keeps a copy so it opens and saves offline.

## Set up

1. **Database.** Create a project at [supabase.com](https://supabase.com). Open **SQL Editor**, paste in all of [`supabase/setup.sql`](supabase/setup.sql) and run it.
2. **Your login.** Go to **Authentication > Users > Add user**, enter your email and a strong password, and confirm the user automatically.
3. **Close sign-ups.** In the **Authentication** sign-in settings, turn off new user sign-ups, and raise the minimum password length for the Email provider.
4. **Connect the app.** Copy the project URL and the **publishable** key into [`public/js/config.js`](public/js/config.js), and put the same URL in the `connect-src` rule in [`public/index.html`](public/index.html). These two are safe to publish. Never use a secret or `service_role` key.
5. **Publish.** Push to GitHub, then set **Settings > Pages > Source** to **GitHub Actions**. Each push to `main` runs the tests and publishes the `public` folder. Free GitHub accounts need the repo to be public for this. To keep it private, connect it to another static host and serve `public`.
6. **Phone.** Open the site, sign in, and choose **Add to Home Screen**.

Supabase may pause free projects that go unused, and its free plan may not include backups. **Settings > Download a copy** in the app saves everything to a file.

## How modules work together

Each file in `public/js/modules` registers one module. They never call each other directly:

- **Signals** are things a module can count per day, such as plans completed or meals made. Goals can target any signal, and Insights compares it with your day ratings.
- **Measures** are amounts per day, such as kcal eaten. Insights compares higher and lower days.
- **Actions** are things a module can be asked to do. Ticking a meal calls `food.meal`, which logs its kcal and takes its ingredients off what's at home.
- **Insights** are short lines a module wants to tell you, some with a button that acts on them.

To add one, create a file there, call `register({ id, name, about, signals, measures, actions, insights, marks, day, view })`, import it in `public/js/app.js` and list it in `public/sw.js`.

## Work on it

```
npm install
npm test        # runs setup.sql on a local Postgres and checks the access rules
npm run dev     # the app with a throwaway database at http://localhost:8421
```
