import { Heading } from '../ui/bits'
import { Link } from '../ui/router'

const REPO = 'https://github.com/zalocncn/amplify-ideas'

export const Privacy = () => (
  <section className="page narrow text">
    <Heading title="Privacy">Privacy</Heading>
    <p>Last changed December 30, 2026. Slipstitch is a demonstration app made by Gonzalo Castro for a competition.</p>
    <h2>Passing one phone around</h2>
    <p>The names and drawings stay in the browser on that device. They are not sent anywhere. “Start over” deletes them.</p>
    <h2>Shared quilts</h2>
    <p>These things are stored so that a quilt can be shared:</p>
    <ul>
      <li>your name, email address and password. The password is stored scrambled, so nobody can read it back;</li>
      <li>the name you use on each quilt, your drawings, and the title, recipient and note of quilts you start.</li>
    </ul>
    <h2>Who sees what</h2>
    <ul>
      <li>Once you take a square, people on the same quilt see your name and which square is yours. If you start a quilt, they see your name from the beginning. They do not see your email address.</li>
      <li>Before the unfolding, your drawing is given to you only. The narrow edge of a finished square is given to whoever draws beside it.</li>
      <li>After the unfolding, everyone on the quilt sees the finished squares, and so does anyone who has the link made for the recipient.</li>
      <li>The person who runs the app can reach the database to keep it working.</li>
    </ul>
    <h2>What is not here</h2>
    <p>No advertising, no visitor tracking, and nothing is sold or given to anyone for marketing. Your browser keeps what it needs to stay signed in. The app and its database run on Amazon Web Services in the United States, which keeps ordinary technical logs, such as internet addresses, for a limited time.</p>
    <h2>Deleting</h2>
    <p>“Erase my drawings and quilts” on <Link href="/account">your account page</Link> works at once. What stays is your sign-in, and a count, without a name, of how many squares you gave back on quilts that still exist.</p>
    <p>To have the sign-in and that count removed as well:</p>
    <ol>
      <li>press “Erase my drawings and quilts”;</li>
      <li>copy the account reference from <Link href="/account">your account page</Link>;</li>
      <li>open a request on <a href={`${REPO}/issues`}>the project page</a> and quote the reference. That page is public, so leave your name and email address out of it.</li>
    </ol>
    <p>Only accounts that have been erased first are removed, so nobody can have yours deleted by quoting its reference.</p>
    <h2>How long things are kept</h2>
    <p>Shared quilts stay until somebody deletes them or the app is taken down. The site speaks to its database over an encrypted connection. No system is perfectly secure, so keep secrets off a quilt. If the law requires it, stored information may have to be handed to a court or an authority.</p>
    <h2>Children</h2>
    <p>Accounts are for people aged 13 and over. A teacher or parent can use the one-device way with younger children, because it stores nothing online.</p>
  </section>
)

export const Terms = () => (
  <section className="page narrow text">
    <Heading title="Terms">Terms</Heading>
    <p>Last changed December 30, 2026.</p>
    <h2>What this is</h2>
    <p>Slipstitch is a free demonstration app made by Gonzalo Castro for a competition. It may change, stop working or be taken down. Save a finished quilt as a picture if you want to keep it.</p>
    <h2>Your drawings</h2>
    <p>What you draw stays yours. You let the app store it and show it to the people on the quilt and to those who have its link.</p>
    <h2>Be decent</h2>
    <p>Do not draw or write anything illegal, hateful, sexual or cruel, or anything you have no right to use. Do not put private details of other people on a quilt. The person who started a quilt can take a square off, and accounts that break these rules can be removed.</p>
    <h2>Your account</h2>
    <p>You need to be 13 or older. Keep your password to yourself.</p>
    <h2>No promises</h2>
    <p>The app is provided as it is, without warranties. As far as the law allows, its maker is not liable for losses that come from using it, including lost drawings. Any liability is limited to what you paid, which is nothing. Rights that your local law gives you as a consumer stay in place.</p>
    <p>If one part of these terms does not hold, the rest still does. A change to them is shown here with a new date.</p>
    <h2>Questions</h2>
    <p>Ask on <a href={`${REPO}/issues`}>the project page</a>. It is public, so leave private details out.</p>
    <h2>The code</h2>
    <p>The code is open source under the MIT License and can be read on <a href={REPO}>the project page</a>.</p>
  </section>
)
