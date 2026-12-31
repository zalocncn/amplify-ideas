# Putting Slipstitch online

Runs on AWS Amplify's Basic plan ($0 a month) in **us-east-2 (Ohio)**. No code changes are needed.

## A. Sign in (the account owner does this)

1. In a terminal: `aws login --region us-east-2`. If it asks for a default region, type `us-east-2`.
2. A browser page opens. Sign in to the AWS account there and approve. No access key is created, copied or typed.
3. Check it: `aws amplifygen3 app list --region us-east-2`. A new account answers `No apps found in this account and region.`

If a command says the credentials expired, repeat step 1.

**Before going on**, open the Amplify console and check that the plan reads **Basic** and overage is off. The command line does not show either. What it does show is the plan of the whole AWS account: `aws freetier get-account-plan-state --region us-east-1`. Some new accounts have an app limit of 0. That shows up in step B2 as `You've reached the maximum number of apps for your account`. Only AWS Support can raise it. Part D works without it.

## B. Deploy

Run these in the project folder.

```sh
export AWS_REGION=us-east-2 AWS_AMPLIFY_TELEMETRY=0
npm ci && npm test && npm run build
aws amplifygen3 app get --app slipstitch-quilt
```

1. `app get` should say the app is not found. If it shows an app that is not this one, change `name` in `amplify.jsonc`, because `deploy` would write over it.
2. Preview: `aws amplifygen3 deploy`. The first one creates the app, its roles, the database and the sign-in service, and applies `migrations/`. It can stay `Queued` for up to an hour, but the first one here took about two minutes in all.
3. Read the end of the output: the backend is `READY`, three things are listed (a `Visit:` address, the branch, the migrations applied), and there is no `Warning:`. The deploy says nothing when the security lint is clean, so ask for it: `aws amplifygen3 db lint --env preview` should answer `(0 rows)`.
4. Test the preview address:
   `npm run test:browser -- --url <Visit address>`. All nine checks should pass. It leaves a few test accounts at example.com behind in the preview database. The password email is not part of it there, so ask for one by hand with a real address.
5. Production, after the account owner says yes: `aws amplifygen3 deploy -e production`. It gets its own backend and its own empty database, so nothing done there wakes the preview.
6. Open the production address in a private window and make one quilt with two accounts. Then check the access rules there, with the address and key of step 7: `npm run test:live -- --backend <backend address> --key <publishable key>`. It ends with `15 rule checks passed`. It leaves four empty sign-ins behind.
7. Fill it with the made-up demo quilts. `aws amplifygen3 backend info --env production` prints the backend address and the publishable key, both public values:
   `npm run demo -- --backend <backend address> --key <publishable key> --site <Visit address>`
   It prints three invitation links (five finished squares each, with free ones beside them) and the link of a finished quilt. It writes the made-up people's sign-ins to `.secrets/demo.json`, which is not committed: keep that file.
8. Run the daily upkeep once by hand and read what it says:
   `npm run demo -- --daily`
   It ends with `finished quilt: opens`. Then schedule it, on a computer that is awake at that hour. Open `crontab -e` and add this line, with the full path of the project folder and of the folder that `which node` names:
   `0 9 * * * cd <project folder> && PATH=<node folder>:$PATH npm run demo -- --daily >> .secrets/daily.log 2>&1`
   On each demo quilt with fewer than three free squares, it deletes visitors' finished drawings, the oldest first, until three are free. A square somebody is still drawing is left alone for six hours. Then it opens the finished quilt in a real browser, which also keeps the backend from pausing. It needs the Chromium that the browser test uses.
   One visitor can fill every free demo square, and then the next visitor finds none until the upkeep runs again. During judging, run it two or three times a day if the hours measured in part C allow it: write `0 9,15,21` in place of `0 9` in the line above. Read `.secrets/daily.log` twice a week: each run should end with `finished quilt: opens`.

Later changes: commit, then repeat 2 to 6. The demo quilts stay. To deploy on every push instead: `aws amplifygen3 app edit --git . --git-branch main`.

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

**Pausing.** On Basic, a backend that nobody uses for 7 days is paused and stays paused. The start page, the example and one-device quilts go on working, but shared quilts do not open. To wake it: `aws amplifygen3 backend resume --app slipstitch-quilt`, then wait until `app get` shows `READY`. 

**Keeping it up through judging (January 16 to February 12, 2027).** Two things pause a Basic backend: seven unused days, and using up the 100 BCU-hours of a month. The second is worse, because `resume` is refused until the 1st of the next month. The hours of all branches count together, preview included. How much an idle backend uses is not known until it is measured:

1. After the first preview deploy, note the reading: `aws amplifygen3 branch get --env preview --name source-upload`, line `BCU-hours this month`. `aws amplifygen3 app get --app slipstitch-quilt` shows the backend's total. Readings lag by about an hour.
2. Leave the preview alone for 24 hours. No open tabs, no tests.
3. Wait one more hour, read both again and write down the difference. The count starts again at zero each month, so do not measure across the 1st: read on or after the 2nd what the new month has used so far. `--output json` shows more digits (`MonthlyBackendCapacityUnitHours`). It has to stay well under 3 a day (100 hours over 31 days is 3.2), with room left for visitors.
4. If it is more than 1 a day, find out why before going on: `aws amplifygen3 logs get -e preview` shows who is calling.
5. Before January 16, delete the preview branch and its data: `aws amplifygen3 branch delete --env preview --name source-upload`. It asks first. A later preview deploy makes a new, empty one.
6. From the production deploy to the end of judging, keep the daily upkeep of step B8 running, and read `.secrets/daily.log` twice a week. It loads the finished demo quilt in a real browser, because a plain download of the page does not reach the database. Once a day is enough to keep the backend from pausing. Two or three times a day keeps demo squares free, but each run spends hours: do it only if step 3 came out under 1 a day, and go back to once a day if step 7 reads too high.
7. Read `BCU-hours this month` for production once a week. Above 60 before the 20th, stop anything automatic except one upkeep run a day.

## D. Without the backend

If the app limit is 0, the same code runs as a plain website, with the example and one-device quilts and without shared quilts:

```sh
npm ci && npm run build
cd dist && zip -r ../slipstitch.zip . && cd ..
```

In the Amplify console choose classic Amplify Hosting, "Deploy without Git", and upload `slipstitch.zip`. Under "Rewrites and redirects" add a rule for single-page apps that answers unknown paths with `/index.html` (200).

## E. Removing somebody's sign-in

People erase their own work on the account page, then ask for the rest with an account reference, the first 8 characters of their id.

1. Find it, and check that nothing is left on it:
   `aws amplifygen3 db query --env production "select u.id, count(m.quilt_id) as quilts from auth.\"user\" u left join public.members m on m.user_id = u.id where left(u.id, 8) = 'REFERENCE' group by u.id"`
2. Exactly one row with `0` quilts: `aws amplifygen3 backend user delete --env production --id <id>`. It cannot be undone.
3. Anything else: answer that the account has to be erased first. References can be seen by people on the same quilt, so this check is what stops one person from deleting another.

## F. Taking it down

`aws amplifygen3 app delete --app slipstitch-quilt` deletes the site, the database and every quilt in it. It cannot be undone.
