# Inviting someone

Sign-ups are closed, so each person gets a login from you. You never need to know their password.

## Once, before the first guest

- [ ] **Connect an email sender** in Supabase, under **Authentication > Emails > SMTP Settings**. Without one, Supabase only writes to members of your own team, and your guest can’t set a password.
- [ ] **Check the site address** under **Authentication > URL Configuration**. It should be where Little Dumpling is published, ending in `/`.
- [ ] **Keep “Secure email change” on** in the Email provider’s settings, so a new address has to be confirmed from both mailboxes.
- [ ] **Add the code to the reset email** if they use an iPhone: put `{{ .Token }}` in the template. Links open in the browser there, not in the app on the home screen.
- [ ] **Try it yourself.** Sign out, tap **Forgot your password?** and see that the email arrives.
- [ ] **Read the [privacy page](../public/privacy.html) and [terms](../public/terms.html)** and check that they’re true for how you run it. Have someone who knows the law where you live look at them if you invite people outside your household.

## For each person

1. In Supabase, open **Authentication > Users > Add user > Create new user**.
2. Enter their email, a long random password, and tick **Auto confirm user**. Don’t keep the password or send it to them. Don’t use *Send invitation*: that link can’t set a first password here.
3. Send them the address of the app and this:

   > Here’s your Little Dumpling. Open the link, tap **Forgot your password?**, type your email and choose your own password. On your phone, pick **Add to Home Screen** afterwards. The privacy page says who can see what: please read it first.

4. Want to share things? Both open **Shared**. One makes a code, the other types it in, and the first one confirms it’s really them.

## Good to know

| They want to… | How |
|---|---|
| Change their email or password, or see their devices | Settings > Account. They don’t need you. |
| Get in after losing their authenticator app | **Lost your authenticator app?** on the sign-in page, with their spare code. Without one: check by voice or in person that it’s really them, then remove the app from their user under **Authentication > Users**. |
| Start again, or leave | Settings > Account > Starting over. It’s immediate and you can’t undo it for them. |
| Have you look at something they wrote | Only if they ask, or there’s no other way. Use `sealed.look` and give a reason: see the README. |
