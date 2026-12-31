# Putting Slipstitch online

Runs on AWS Amplify's Basic plan ($0 a month) in **us-east-2 (Ohio)**. No code changes are needed.

## A. Sign in (the account owner does this)

1. In a terminal: `aws login --region us-east-2`. If it asks for a default region, type `us-east-2`.
2. A browser page opens. Sign in to the AWS account there and approve. No access key is created, copied or typed.
3. Check it: `aws amplifygen3 app list --region us-east-2`. A new account answers `No apps found in this account and region.`

If a command says the credentials expired, repeat step 1.

**Before going on**, open the Amplify console and check that the plan reads **Basic** and overage is off. Some new accounts have an app limit of 0. That shows up in step B2 as `You've reached the maximum number of apps for your account`. Only AWS Support can raise it. Part D works without it.

## B. Deploy

Run these in the project folder.

```sh
export AWS_REGION=us-east-2 AWS_AMPLIFY_TELEMETRY=0
npm ci && npm test && npm run build
aws amplifygen3 app get --app slipstitch-quilt
```

1. `app get` should say the app is not found. If it shows an app that is not this one, change `name` in `amplify.jsonc`, because `deploy` would write over it.
2. Preview: `aws amplifygen3 deploy`. The first one creates the app, its roles, the database and the sign-in service, and applies `migrations/`. It can stay `Queued` for up to an hour.
3. Read the end of the output: the backend is `READY`, three things are listed (a `Visit:` address, the branch, the migrations applied), and there is no `Warning:` from the security lint.
4. Test the preview address:
   `npm run test:browser -- --url <Visit address>`. All five checks should pass. It leaves a few test accounts at example.com behind in the preview database. The password email is not part of it there, so ask for one by hand with a real address.
5. Production, after the account owner says yes: `aws amplifygen3 deploy -e production`. It gets its own empty database.
6. Open the production address in a private window and make one quilt with two accounts.

Later changes: commit, then repeat 2 to 6. To deploy on every push instead: `aws amplifygen3 app edit --git . --git-branch main`.

Never edit a migration that has been deployed. Add a new one with `aws amplifygen3 local migration create <name>`.

## C. What it uses, and what would cost money

| Used | Basic plan allows | When it runs out |
|---|---|---|
| Hosting | 1 million requests and 100 GB a month | the site stops until the next month |
| Builds | 5 vCPU-hours and 400 GB-hours a month | new builds wait until the next month |
| Database, sign-in, data API | 100 BCU-hours a month for each backend | the backend pauses |
| Database storage | 1 GB for each branch, 2 GB in all | the backend pauses |
| Emails (password reset) | 100 a day | further emails are not sent |

Going over a Basic limit stops things. It does not start a bill. Money would only be spent by:

- moving to a paid plan, or turning on overage there;
- **logs.** Amplify writes logs to CloudWatch, which bills separately. The first 5 GB a month are free, and this app writes far less. A budget alert at $1 in the Billing console catches surprises;
- adding other AWS services, such as a custom domain bought through AWS. This app adds none.

**Pausing.** On Basic, a backend that nobody uses for 7 days is paused and stays paused. The start page, the example and one-device quilts go on working, but shared quilts do not open. To wake it: `aws amplifygen3 backend resume --app slipstitch-quilt`, then wait until `app get` shows `READY`. Opening any shared quilt at least twice a week keeps it from pausing.

## D. Without the backend

If the app limit is 0, the same code runs as a plain website, with the example and one-device quilts and without shared quilts:

```sh
npm ci && npm run build
cd dist && zip -r ../slipstitch.zip . && cd ..
```

In the Amplify console choose classic Amplify Hosting, "Deploy without Git", and upload `slipstitch.zip`. Under "Rewrites and redirects" add a rule for single-page apps that answers unknown paths with `/index.html` (200).

## E. Taking it down

`aws amplifygen3 app delete --app slipstitch-quilt` deletes the site, the database and every quilt in it. It cannot be undone.
