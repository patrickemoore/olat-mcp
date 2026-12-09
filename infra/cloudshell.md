# Deploy olat-mcp to your own Google Cloud project

<walkthrough-tutorial-duration duration="5"></walkthrough-tutorial-duration>

## Run the setup

In the terminal below, run:

```bash
./scripts/cloudshell-setup.sh
```

It creates a Google Cloud project for you, links it to your billing account and
deploys your own olat-mcp instance to Cloud Run. This takes about 5 minutes. For
one student it stays inside Google Cloud's free tier.

When it finishes it prints two things to do next.

## Next steps

1. **Sign in to OLAT from your own computer.** Cloud Shell has no browser
   window for the edu-ID sign-in, so run the `olat-mcp login` command the setup
   printed on your laptop.
2. **Add it to Claude.** Open the connector link the setup printed. When the
   sign-in page asks for your owner code, paste the code the setup showed you.

<walkthrough-conclusion-trophy></walkthrough-conclusion-trophy>

You can now ask Claude things like "what's new in my OLAT courses?".
