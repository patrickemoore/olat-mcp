# Using OLAT from your phone without the server

When your laptop is off, an assistant on your phone can still answer "what's new on OLAT?"
if OLAT's notification emails reach a mailbox it can read, such as Gmail. No code, no
server, no cost.

1. **Subscribe.** OLAT only emails news for things you subscribe to. Press **Subscribe** on
   each folder, forum and news element you care about. Check the list under
   **Subscriptions** in the top bar.
2. **Turn on email.** In **System settings**, set **E-mail notification** to every two hours
   (or daily) and **E-mail delivery** to the internal inbox plus your address.
3. **Forward from UZH mail.** Sign in at <https://outlook.office.com>, open **Settings >
   Mail > Rules > Add new rule**. Condition: **Subject or body includes** `lms.uzh.ch`
   (every OLAT notification links there). Action: **Redirect to** your private address.
   This forwards only OLAT mail, not the rest of your UZH mailbox.
4. **Test.** In OLAT, **Subscriptions > News > Send news via e-mail**, then check that it
   arrives.
5. **Ask.** With the Gmail connector on, ask "what's new on OLAT this week?".

If Exchange refuses to forward outside UZH you get a bounce. Then use the personal RSS feed
(**Subscriptions > RSS news Feed**) in a feed reader instead. Its link contains a token that
works without signing in, so keep it private.

The OLAT calendar has an iCal feed, but at UZH it is usually empty, so it is not part of this
setup.
