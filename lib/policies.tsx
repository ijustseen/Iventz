import Link from 'next/link'
import { googleId } from './google-analytics'
import type { ReactNode } from 'react'
import { operator, type PageName } from './site'
import { sentryDsn, statisticsEnabled } from './monitoring'

type Document = { intro: string; sections: [string, string, ReactNode][] }
function section(id: string, title: string, body: ReactNode): [string, string, ReactNode] {
  return [id, title, body]
}
const email = <a href={'mailto:' + operator.email}>{operator.email}</a>
const identity = (
  <>
    {operator.name}, {operator.location}
  </>
)
const privacy = <Link href="/privacy">Privacy Policy</Link>
const cookies = <Link href="/cookies">Cookie Policy</Link>
const guidelines = <Link href="/guidelines">Community Guidelines</Link>
const contact = <Link href="/contact">contact Iventz</Link>

export const policies: Record<PageName, Document> = {
  terms: {
    intro:
      'Iventz is a free, independent student project for finding and sharing events. These terms explain the agreement you make when you join the community.',
    sections: [
      section(
        'service',
        'Using Iventz',
        <>
          <p>
            {operator.name} operates Iventz from {operator.location}. You can browse and search
            without an account. When you sign in, you agree to these terms and the {guidelines}. You
            can save or print this page. The {privacy} and {cookies} explain data use and optional
            choices.
          </p>
          <p>
            You must be able to enter this agreement under the law that applies to you. If you need
            a parent’s or guardian’s permission, obtain it before joining. Check any separate age
            requirements set by event organizers.
          </p>
        </>,
      ),
      section(
        'account',
        'Your account',
        <>
          <p>
            Use an email address or Google account you control. Keep sign-in links private. Sign out
            on shared devices and{' '}
            <Link href="/contact?topic=security">report suspected misuse</Link>. Choose a public
            name that does not impersonate someone else.
          </p>
          <p>
            You can stop using Iventz at any time. To close your account,{' '}
            <Link href="/contact?topic=deletion">request deletion</Link> from your account address.
            A person will review the request. Signing out ends the session on this device. If you
            signed in with Google, you can also remove Iventz’s access in your Google Account. The{' '}
            <Link href="/privacy#google">Privacy Policy</Link> explains how.
          </p>
        </>,
      ),
      section(
        'events',
        'Event details, tickets and deadlines',
        <>
          <p>
            Members share announcements from other sites. The person who shares an event may have no
            connection to the organizer. Iventz does not sell tickets, reserve places, collect
            attendance fees or run the events listed by members.
          </p>
          <p>
            “Going” adds an event to your private calendar. It does not register you. Check the
            original source for the time zone, cancellations, eligibility, price, accessibility and
            refunds before making plans. A deadline may apply only to a particular pass. Any ticket
            or registration agreement is with the outside provider.
          </p>
        </>,
      ),
      section(
        'contributions',
        'What you share',
        <>
          <p>
            Submit public links and accurate details. Write your own notes. Only share content you
            have permission to use. Do not upload private messages, sign-in links, personal
            invitations or lists of participants. Never use Iventz to harass, scam, impersonate or
            expose another person.
          </p>
          <p>
            You keep the rights to your contributions. You allow Iventz to store, format, display
            and technically distribute them worldwide, without payment or exclusivity, only to
            operate and moderate the service. This includes using hosting providers. This permission
            ends when the content is removed, subject to necessary backups, dispute handling and
            legal duties. It does not transfer rights to third-party announcements.
          </p>
          <p>
            Delete your own comments using the bin button. Use Edit post to update your note or
            correct event facts. Other members can suggest an edit for you or a moderator to review.
            Check the organizer’s announcement before accepting. Delete post permanently removes
            your post, all its dates, comments, reactions and plans on Iventz. Registrations with
            the organizer stay in place. To request removal of someone else’s post,{' '}
            <Link href="/contact?topic=correction">send us the link</Link>. Public event facts may
            still be available independently of your contribution.
          </p>
        </>,
      ),
      section(
        'ranking',
        'How listings are prepared and ranked',
        <>
          <p>
            We compare source links, names, places and dates. Software, including AI when available,
            may propose descriptions and tags. Check the preview before publishing. A duplicate can
            link to the original post, and ambiguous submissions may be held for review. The
            original contributor keeps the credit.
          </p>
          <p>
            Discover orders upcoming events by date. Latest sorts by publication time. A location
            filter limits either feed and search to the place you pick. Choosing interests enables
            For you. It prioritizes those topics and considers your profile city, events you liked,
            saved or plan to attend, upcoming deadlines, dates and recent posts. We vary the topics
            and contributors and give less priority to events already in your plans. Clear your
            interests to turn off personalization. Iventz does not sell placement in these results.
          </p>
        </>,
      ),
      section(
        'moderation',
        'Moderation and appeals',
        <>
          <p>
            Automated checks can reject private links, limit repeated requests, identify duplicates
            or flag inconsistencies. We may correct, limit or remove unlawful, unsafe, misleading or
            infringing content and restrict accounts for serious or repeated violations. We consider
            context, the impact on others and the interests of the author. A person reviews reported
            violations and appeals.
          </p>
          <p>
            Use <Link href="/contact?topic=report">Contact &amp; reports</Link> to flag a problem.
            We explain restrictions and how to challenge them to the affected member where
            permitted. If you disagree, <Link href="/contact?topic=appeal">request a review</Link>{' '}
            with the decision and relevant information. You retain other available legal remedies.
          </p>
        </>,
      ),
      section(
        'changes',
        'Availability and changes',
        <>
          <p>
            Features can change and the service can be interrupted. We aim to correct errors, but
            cannot guarantee a complete or up-to-date catalogue. We will explain material changes to
            these terms on the site before they take effect and ask for renewed agreement when
            required.
          </p>
          <p>
            Austrian law applies to the extent permitted by law. Mandatory protections in your
            country of residence, statutory liability and access to the courts available to you
            remain unaffected. For questions, {contact}.
          </p>
        </>,
      ),
    ],
  },
  privacy: {
    intro:
      'You can search without joining. If you sign in, you decide which events to save and which details to publish. This notice also covers people mentioned in public event announcements.',
    sections: [
      section(
        'controller',
        'Who is responsible?',
        <p>
          The controller is {identity}. Write to {email} or{' '}
          <Link href="/contact?topic=privacy">make a privacy request</Link>. See the{' '}
          <Link href="/imprint">Impressum</Link> for details about the project.
        </p>,
      ),
      section(
        'processing',
        'What we use and why',
        <>
          <p>
            These are the purposes and legal bases under the{' '}
            <a href="https://eur-lex.europa.eu/eli/reg/2016/679/oj">
              General Data Protection Regulation (GDPR)
            </a>
            .
          </p>
          <ul>
            <li>
              <strong>Browsing and security.</strong> Requests can include your IP address,
              requested URL, timestamp, device and browser details, and error information. We need
              to deliver pages, diagnose failures and prevent abuse. These are legitimate interests
              under Article 6(1)(f). Search and filter text is processed in your browser.
            </li>
            {sentryDsn && (
              <li>
                <strong>Error monitoring.</strong> When the site fails in your browser or on our
                server, a technical report goes to Sentry. It holds the error text, code location,
                page path without search or sign-in parameters, browser and system version, and the
                recent technical steps before the failure. We remove email addresses, tokens,
                cookies, form content and account identifiers before sending, do not ask Sentry to
                store your IP address, and record no screen or session replay. Nothing is saved on
                your device for this. We rely on our legitimate interest in a working and secure
                service under Article 6(1)(f).
              </li>
            )}
            {googleId ? (
              <li>
                <strong>Google Analytics 4.</strong> With your consent under Article 6(1)(a), we
                count visits to the feed, search, event pages and listings. Google receives a page
                category, time, referring site, browser and device details and pseudonymous cookie
                IDs. Google processes your IP address to derive approximate location. We exclude
                search text, account IDs, profiles, calendars and sign-in pages from page views. We
                use no advertising features or Google signals. You can withdraw consent in Cookie
                settings.
              </li>
            ) : (
              statisticsEnabled && (
                <li>
                  <strong>Anonymous statistics.</strong> Only if you allow it in Cookie settings,
                  Vercel Web Analytics and Speed Insights count page views and measure loading
                  speed. They receive the page path, referring site, browser, device type, system
                  and country, and set no cookies. Vercel derives a visitor hash from the request
                  that resets daily and is not stored in your browser. We see aggregated figures
                  only and do not link them to accounts. The legal basis is consent under Article
                  6(1)(a).
                </li>
              )
            )}
            <li>
              <strong>Account and personal tools.</strong> We use your email, account identifier,
              session and sign-in information to authenticate you. Your profile, optional photos,
              interests, saves, likes and plans provide features you request under Article 6(1)(b).
              An account is optional, but we need a sign-in method for those features.
            </li>
            <li>
              <strong>Google sign-in.</strong> If you choose Google, Supabase receives an account
              identifier, email address and basic Google profile information, which may include a
              name and photo. We use those details for authentication and account management under
              Article 6(1)(b). Your public name is chosen separately. See{' '}
              <Link href="/privacy#google">Google user data</Link> for storage, sharing and
              deletion.
            </li>
            <li>
              <strong>Community contributions.</strong> We use submitted URLs, facts, notes, review
              status, drafts, comments and timestamps to prepare posts, identify duplicates and host
              discussions under Article 6(1)(b). Where public announcements identify other people,
              we rely on our legitimate interest in providing accurate listings with attribution
              under Article 6(1)(f), subject to their rights.
            </li>
            <li>
              <strong>Reports and support.</strong> Messages, sender details and supporting
              information help us resolve requests, protect the community and defend claims under
              Article 6(1)(f). We process data under Article 6(1)(c) to meet legal obligations such
              as responding to data rights requests.
            </li>
            <li>
              <strong>Optional choices.</strong> We rely on consent under Article 6(1)(a) for
              remembering your feed order
              {googleId ? ', Google Analytics' : statisticsEnabled && ', anonymous statistics'} and
              optional AI processing of your own personal data in pasted text. You may refuse or
              withdraw consent without affecting earlier lawful processing.
            </li>
          </ul>
        </>,
      ),
      section(
        'google',
        'Google user data',
        <>
          <p>
            Google sign-in is optional. When you choose <strong>Continue with Google</strong>,
            Iventz requests only the basic sign-in permissions <code>openid</code>,{' '}
            <code>email</code> and <code>profile</code>. Google then shares your Google account
            identifier, your email address and whether it is verified, your name and the link to
            your profile picture. Iventz does not request or access your Google Calendar, Gmail,
            contacts, Drive files or any other Google data.
          </p>
          <ul>
            <li>
              <strong>Use.</strong> We use this data only to create your Iventz account, sign you
              in, recognize you when you return and contact you about your account or a request you
              made. We do not use it for advertising, profiling or training AI models, and we do not
              send it to Z.ai or OpenAI. Your Google name and picture are not shown to other
              members. You choose a public name and photo yourself.
            </li>
            <li>
              <strong>Storage.</strong> The data is stored with your account record in Supabase
              Auth, in our project in Frankfurt, Germany. Your browser keeps the session described
              in the {cookies}. Iventz does not store Google access tokens in its database and does
              not use them to call Google services.
            </li>
            <li>
              <strong>Sharing.</strong> We do not sell Google user data or transfer it to third
              parties. Supabase processes it on our behalf as the hosting provider listed under{' '}
              <Link href="/privacy#providers">Service providers and transfers</Link>. The operator
              can view it only when needed to run the service, handle your request, investigate
              abuse or meet a legal duty.
            </li>
            <li>
              <strong>Retention and deletion.</strong> We keep the data while your account exists.
              To delete it, <Link href="/contact?topic=deletion">request account deletion</Link> or
              write to {email}. You can also remove Iventz’s access at any time under{' '}
              <a href="https://myaccount.google.com/connections">Third-party apps &amp; services</a>{' '}
              in your Google Account. Removing access stops future sign-ins with Google. It does not
              delete your Iventz account.
            </li>
          </ul>
          <p>
            Our use of information received from Google APIs follows the{' '}
            <a href="https://developers.google.com/terms/api-services-user-data-policy">
              Google API Services User Data Policy
            </a>
            , including its Limited Use requirements.
          </p>
        </>,
      ),
      section(
        'visibility',
        'Who can see what?',
        <>
          <p>
            <strong>Public.</strong> When you share an event, anyone can see your chosen name, a
            public profile link, any city or bio you add, your note, the listing and its sources.
            Comments, their author names, timestamps and aggregate like counts are public. Earned
            badges reflect visible posts and the likes they receive. Public pages may be indexed or
            copied by others.
          </p>
          <p>
            <strong>Profile photos and covers.</strong> When you save a photo, the editor sends a
            cropped JPEG to public Supabase Storage. Anyone with its link can view it, even before
            your first post. Your avatar also appears on existing posts and comments. Only upload
            images you have the right to share. We do not automatically publish your Google account
            photo.
          </p>
          <p>
            <strong>Private.</strong> Other members cannot browse your account email, interests,
            individual likes, saved events, attendance plans, calendar, submissions or drafts. The
            operator and service providers may access data when needed to run the site, investigate
            a report or handle a request.
          </p>
          <p>
            <strong>Corrections and notifications.</strong> The author and moderators can see
            pending suggestions with your explanation. Omit private information. Accepted facts
            become public. In your private inbox we show decisions, reminders of deadlines within 72
            hours and changes to events you saved or marked Going. We store which notices you have
            read. This feature sends no emails or device notifications.
          </p>
          <p>
            Event choices can reveal sensitive information. Avoid entering sensitive details about
            yourself or others. If you select interests, your browser uses them, your optional
            profile city and your likes, saves and attendance plans to rank posts. It looks for
            similar topics, tags, formats and contributors in the available events. We do not
            request your device location or send this ranking to an AI service. We do not infer
            sensitive traits from attendance or make decisions with legal or similarly significant
            effects solely by automation.
          </p>
        </>,
      ),
      section(
        'imports',
        'Public sources and AI',
        <>
          <p>
            Members supply links to organizers, partners and registration services. We may retrieve
            the source and up to two related public pages, including public details about organizers
            or speakers. The source site receives a server request. We do not pass along your
            browser cookies. If your information appears in a listing, you can{' '}
            <Link href="/contact?topic=privacy">object or request correction or removal</Link>{' '}
            without an account.
          </p>
          <p>
            If a Luma page is restricted, you can write your own announcement using only public
            details. Preparing that preview replaces the submitted link and note. This option uses
            no external AI. The announcement is public only after you choose to share it.
          </p>
          <p>
            For a public website, our server can send cleaned extracts and event details to Z.ai
            and, if needed, OpenAI. A model can suggest a title, location, organizer, time, summary
            and tags. Contact details are filtered where possible, but names may remain. We do not
            send your account profile, private calendar or “Why share” note to these models.
          </p>
          <p>
            For social posts we ask you for the announcement text. Screenshot recognition runs on
            your device. The image stays there. Text you submit goes to Iventz for processing.
            External AI is off for pasted or recognized text unless you select it for that
            submission. You can instead use manual details. Remove personal information before
            sending. Leave the box unchecked for future requests or {contact} about earlier
            processing.
          </p>
        </>,
      ),
      section(
        'providers',
        'Service providers and transfers',
        <>
          <p>
            Our Supabase project is in Frankfurt, Germany. Providers may process limited data
            outside the European Economic Area for operations, security or support. A European
            database region alone does not restrict all processing to Europe.
          </p>
          <ul>
            <li>
              <a href="https://supabase.com/legal/privacy-resources/data-residency-and-transfers-faq">
                Supabase
              </a>{' '}
              provides sign-in, database storage and related email delivery. Its transfer
              information describes standard contractual clauses for access from the US and
              Singapore.
            </li>
            <li>
              <a href="https://policies.google.com/privacy">Google</a> handles Google sign-in when
              chosen and email correspondence sent to the project’s Gmail address. Google processes
              data in several countries, including the US.
            </li>
            <li>
              <a href="https://docs.z.ai/legal-agreement/privacy-policy">Z.ai</a> describes
              Singapore as the usual processing location for API data. Its retention depends on
              service, security, support and legal needs.{' '}
              <a href="https://developers.openai.com/api/docs/guides/your-data">OpenAI</a> may
              process data in the US. We request no stored completion. Its default abuse monitoring
              logs may retain content for up to 30 days, with legal exceptions.
            </li>
            <li>
              When the site is served through{' '}
              <a href="https://vercel.com/legal/privacy-policy">Vercel</a>, it handles connection,
              delivery and security data.
              {statisticsEnabled &&
                !googleId &&
                ' With your permission it also provides Web Analytics and Speed Insights.'}{' '}
              This can include processing in the US.
            </li>
            {googleId && (
              <li>
                Google Ireland Limited provides{' '}
                <a href="https://policies.google.com/technologies/partner-sites">
                  Google Analytics
                </a>{' '}
                for traffic reports when you opt in. Google may process data in the US. This choice
                is independent of Google sign-in.
              </li>
            )}
            {sentryDsn && (
              <li>
                <a href="https://sentry.io/privacy/">Sentry</a> (Functional Software, Inc.) receives
                error reports. We use its EU data region in Frankfurt. Sentry is a US company and
                may access data from the US for support and security.
              </li>
            )}
          </ul>
          <p>
            Transfers outside the EEA require an applicable adequacy decision or another valid
            safeguard, such as the European Commission’s standard contractual clauses. Contact us
            for details or a copy of the safeguards for a particular service. Following an external
            event link takes you to a separate site with its own privacy practices. We do not sell
            personal data.
          </p>
        </>,
      ),
      section(
        'retention',
        'How long we keep data',
        <>
          <ul>
            <li>
              Profile details and interests remain until changed or the account is removed. You can
              remove or replace either photo in Edit profile. We request removal of the old file
              after saving. Cached copies may remain temporarily and failed cleanups can require
              manual removal. Reactions and plans remain until you undo them, the event is removed
              or the account is deleted.
            </li>
            <li>
              Submission history, including drafts and source links, is kept to support review,
              prevent duplicates and document attribution while the account exists. Deleting your
              post removes your submission for it. Other members keep their own submitted links and
              notes. A preview’s 30-minute publication window does not delete its record. We do not
              store the original page HTML, uploaded image or pasted text as a separate submission
              field. Extracted fields can contain parts of that text.
            </li>
            <li>
              We retain your edits and suggestions for review until the related session or your
              account is removed. We clear notifications older than 90 days the next time your inbox
              syncs. Removing the session or account also removes those notifications.
            </li>
            <li>
              Comments remain until deleted, moderated, or removed with the account or event. After
              account deletion shared listings can remain with the name removed. We review personal
              details in the note or the listing as part of a deletion request.
            </li>
            <li>
              We keep reports and correspondence until the issue and any related appeal are
              resolved. We retain only what is needed longer for legal duties or claims. Operational
              logs and backups follow the relevant provider’s security and recovery schedules. A
              deleted record may remain in a restricted backup until it rotates out.
            </li>
            {sentryDsn && <li>Sentry deletes error reports after 90 days at most.</li>}
            {googleId ? (
              <li>
                Google Analytics retains user and event data for two months for detailed analysis.
                Returning visits do not restart this period. Aggregate reports can remain available
                longer.
              </li>
            ) : (
              statisticsEnabled && (
                <li>
                  Statistics contain no account data and are kept in aggregated form for the period
                  of our Vercel plan.
                </li>
              )
            )}
          </ul>
          <p>See the {cookies} for device storage periods and controls.</p>
        </>,
      ),
      section(
        'rights',
        'Your rights and choices',
        <>
          <p>
            You can request access, correction, erasure, restriction and, where applicable, a
            portable copy of your data. You can withdraw consent at any time.{' '}
            <strong>
              You can object to processing based on legitimate interests for reasons related to your
              particular situation.
            </strong>{' '}
            If you object, we will stop unless there are overriding legitimate grounds or a need to
            handle legal claims.
          </p>
          <p>
            In <Link href="/?view=profile">your profile</Link> you can edit your details, clear
            interests and download account data. To make a request or{' '}
            <Link href="/contact?topic=deletion">close an account</Link>, contact {email}. We may
            ask for limited information to verify identity. We normally respond within one month and
            will explain any permitted extension within that month.
          </p>
          <p>
            You can lodge a complaint with your local supervisory authority or the{' '}
            <a href="https://dsb.gv.at/eingabe-an-die-dsb/beschwerde">
              Austrian Data Protection Authority
            </a>
            , Barichgasse 40–42, 1030 Vienna, Austria,{' '}
            <a href="mailto:dsb@dsb.gv.at">dsb@dsb.gv.at</a>.
          </p>
        </>,
      ),
    ],
  },
  cookies: {
    intro: googleId
      ? 'Iventz uses essential storage for sign-in, language, theme and cookie choices. Remembering feed order and Google Analytics cookies are separate, optional choices. We use no advertising cookies.'
      : 'Iventz uses essential browser storage, including the language and theme you pick, and one optional feed preference.' +
        (statisticsEnabled
          ? ' With your permission we count visits anonymously, without cookies.'
          : '') +
        ' We do not use advertising pixels, analytics cookies or cross-site tracking.',
    sections: [
      section(
        'choices',
        'Your choice',
        <>
          <p>
            You can browse, sign in and use your calendar with essential storage only. Remembering
            feed order{statisticsEnabled && ' and measuring visits'}{' '}
            {statisticsEnabled ? 'are' : 'is'} optional.
            {statisticsEnabled &&
              ' Choose each separately in Cookie settings or use Allow all to enable both.'}
          </p>
          <p>
            You can change your choice at any time in <strong>Cookie settings</strong> in the
            footer. “Essential only” removes the feed cookie. The current tab stays open and your
            next visit uses the default order.
            {googleId
              ? ' Turning off Google Analytics stops measurement and removes the analytics cookies. It does not erase past reports.'
              : statisticsEnabled &&
                ' Turning off “Anonymous statistics” stops measurement immediately.'}
          </p>
        </>,
      ),
      section(
        'inventory',
        'What this browser stores',
        <>
          <dl className="storage-list">
            <dt>iventz_choice · Essential cookie</dt>
            <dd>
              Remembers the version, your choices and their expiry for 180 days from your decision.
              It contains no account identifier.
            </dd>
            <dt>iventz_lang · Essential cookie</dt>
            <dd>
              Set only when you pick English or Deutsch. It stores that language code for 180 days
              so the interface stays in the language you asked for. Without it, your browser’s
              language setting decides and nothing is stored.
            </dd>
            <dt>iventz_theme · Display setting</dt>
            <dd>
              Selecting Light or Dark in <strong>Settings</strong> stores that choice for 180 days
              on this device. System removes this cookie and follows your device.
            </dd>
            <dt>iventz_feed · Optional cookie</dt>
            <dd>
              Stores Latest or the default Discover / For you order. It expires with your choice,
              within 180 days. It contains no search terms, topics or event IDs.
            </dd>
            {googleId && (
              <>
                <dt>_ga and _ga_{googleId.slice(2)} · Optional Google Analytics cookies</dt>
                <dd>
                  These first-party cookies distinguish browsers and keep track of visits. They
                  expire with your choice or sooner, within 180 days.
                </dd>
              </>
            )}
            <dt>sb-…-auth-token · Essential local storage</dt>
            <dd>
              Supabase stores session information for your requested sign-in on this browser. It is
              refreshed during use and cleared on sign-out or when the session becomes invalid. A
              temporary code verifier supports the sign-in exchange. If you abandon sign-in, it can
              remain until another attempt or until you clear site data.
            </dd>
            <dt>iventz.auth.return · Essential local storage</dt>
            <dd>
              Remembers the section, event, date or profile to return to after sign-in. It is
              removed after the return. An unfinished request can leave it until the next sign-in or
              until you clear site data.
            </dd>
            <dt>iventz.preview.1 · Local demo only</dt>
            <dd>
              In a preview without a connected database, this holds the demo profile and actions in
              this browser until site data is cleared. Never enter private data in a shared demo.
            </dd>
          </dl>
        </>,
      ),
      section(
        'measurement',
        'Statistics and error reports',
        <>
          {googleId ? (
            <p>
              Only after you allow Google Analytics do we load the Google tag on public event and
              discovery pages. Google measures visits using the cookies listed above. We send page
              categories and leave out search terms. See the {privacy} for details.
            </p>
          ) : statisticsEnabled ? (
            <p>
              <strong>Anonymous statistics are optional.</strong> Only after you allow them, Vercel
              Web Analytics and Speed Insights load a script from this site and send page views and
              loading times. They store nothing in cookies or local storage and do not follow you to
              other sites.
            </p>
          ) : (
            <p>Visitor statistics are disabled on this site.</p>
          )}
          {sentryDsn ? (
            <p>
              <strong>Error reports</strong> are sent to Sentry when something breaks. They use no
              cookies or other device storage, so they have no switch here. The {privacy} explains
              what a report contains and how to object.
            </p>
          ) : (
            <p>Automated browser error reporting is disabled.</p>
          )}
        </>,
      ),
      section(
        'controls',
        'Clearing storage',
        <>
          <p>
            Cookies are sent to the site by your browser. Local storage stays in the browser until
            the app reads it. Your browser may also cache assets such as fonts and language files
            for screenshot recognition. Browser settings can clear or block storage. Clearing it may
            end a session, interrupt sign-in or reset your preferences. Your online account remains
            available.
          </p>
          <p>
            If you follow a Google sign-in or event link, the destination may use its own cookies.
            Iventz cannot change those preferences. See our {privacy} for the services we use.
          </p>
        </>,
      ),
    ],
  },
  guidelines: {
    intro:
      'Help people find an event, understand what it involves and decide whether to go. These rules apply to posts, profiles, comments and submissions.',
    sections: [
      section(
        'sources',
        'Share a reliable source',
        <>
          <p>
            Use a public event page, social announcement or registration link. If a Luma page is
            restricted, you may write an announcement without a link using information you have
            permission to share publicly. Make sure the date, location, price and organizer match
            the source. Keep ticket discounts separate from application deadlines. If a date
            changes, <Link href="/contact?topic=correction">send a correction</Link> with the
            official update.
          </p>
          <p>
            When an event is already listed, join the existing discussion. Do not submit duplicates
            to gain credit. Say when you organize, sponsor or stand to benefit from an event. Avoid
            unrelated promotions and undisclosed paid endorsements.
          </p>
        </>,
      ),
      section(
        'rights',
        'Respect privacy and creative work',
        <>
          <p>
            Write in your own words. Link to the original instead of copying articles, artwork or
            photos without permission. Do not share private invitations, access tokens, student
            lists, private group conversations, personal contact details or sensitive information
            about other people.
          </p>
          <p>
            If you own material used without permission,{' '}
            <Link href="/contact?topic=copyright">submit a rights notice</Link> with the exact page,
            the original work and your relationship to it.
          </p>
        </>,
      ),
      section(
        'conduct',
        'Keep discussions safe',
        <p>
          Disagreement is welcome. Harassment, hate, threats, sexual exploitation, unlawful content,
          impersonation, fraud, malicious links, spam and manipulation of reactions are prohibited.
          Do not automate abusive requests, bypass access restrictions or interfere with the
          service.
        </p>,
      ),
      section(
        'report',
        'If something goes wrong',
        <>
          <p>
            Anyone may <Link href="/contact?topic=report">report content</Link> without an account.
            Include the exact page, the issue and enough context to check it. For suspected
            illegality, use the <Link href="/contact?topic=illegal">illegal content notice</Link>.
            Do not attach or redistribute harmful material. For immediate danger, contact local
            emergency services.
          </p>
          <p>
            We review the source, context and applicable rules. We can correct a post, ask for
            clarification, limit visibility, remove content or restrict an account. See the{' '}
            <Link href="/terms#moderation">moderation process</Link> or{' '}
            <Link href="/contact?topic=appeal">appeal a decision</Link>.
          </p>
        </>,
      ),
    ],
  },
  imprint: {
    intro: 'Iventz is an independent, non-commercial student project based in Linz, Austria.',
    sections: [
      section(
        'operator',
        'Operator and media owner',
        <>
          <p lang="de">Medieninhaber und Herausgeber gemäß § 25 Mediengesetz</p>
          <address>
            <strong>{operator.name}</strong>
            <br />
            {operator.location}
            <br />
            {email}
          </address>
          <p>
            The operator runs the project as a private individual and is responsible for the website
            and the processing of personal data.
          </p>
        </>,
      ),
      section(
        'purpose',
        'Purpose and editorial direction',
        <>
          <p>
            Iventz helps people discover local events and plan participation. Its focus is on
            student life, education, technology, culture and community activities. Members
            contribute links, event information and comments. Contributors express their own views.
          </p>
          <p>
            Iventz is independent of Johannes Kepler University Linz, event organizers and ticket
            providers. An event listing does not imply a partnership or endorsement.
          </p>
          <p lang="de">Grundlegende Richtung und Zweck des Mediums</p>
          <p lang="de">
            Privates, nicht kommerzielles Studierendenprojekt zur Information über Veranstaltungen,
            insbesondere aus Bildung, Technologie, Kultur und dem lokalen Gemeinschaftsleben.
            Nutzerinnen und Nutzer können Hinweise auf Veranstaltungen und eigene Kommentare
            veröffentlichen.
          </p>
        </>,
      ),
      section(
        'contact',
        'Point of contact',
        <p>
          Users, rights holders and authorities can contact {operator.name} directly at {email} in
          English or German. For assistance, corrections and notices, use{' '}
          <Link href="/contact">Contact &amp; reports</Link>. See also the {privacy}.
        </p>,
      ),
    ],
  },
  accessibility: {
    intro:
      'Iventz aims to make event discovery, sharing and planning usable with a keyboard, assistive technology and small screens.',
    sections: [
      section(
        'navigation',
        'Using the site',
        <p>
          Press Tab to move between controls. The first focusable link skips to the main content.
          Use Enter to follow links, Enter or Space to activate buttons, and Escape to close
          dialogs. Event information appears in text alongside illustrations. Use the list view in
          Calendar if the month grid is hard to navigate.
        </p>,
      ),
      section(
        'limits',
        'Known limitations',
        <p>
          Some event announcements and booking services are maintained by third parties. Their
          accessibility can vary. Text recognized from a screenshot may contain errors. You can type
          the event details yourself. The site has not undergone a complete independent
          accessibility audit.
        </p>,
      ),
      section(
        'feedback',
        'Tell us about a barrier',
        <p>
          Send <Link href="/contact?topic=accessibility">accessibility feedback</Link> or write to{' '}
          {email}. Describe the page, what you were trying to do and what would help. Device and
          assistive technology details are optional.
        </p>,
      ),
    ],
  },
  contact: {
    intro:
      'Contact the person who operates Iventz. You can write in English or German without an account. Email us directly or prepare a message below.',
    sections: [
      section(
        'notices',
        'Reports and notices',
        <>
          <p>
            For possible illegal content, provide the precise URL, the reason it may be unlawful and
            any information needed to locate it. Include your name and email and confirm that the
            information is accurate and complete to the best of your knowledge. You may omit name
            and contact details for notices involving suspected child sexual abuse or exploitation.
            Never send copies of such material.
          </p>
          <p>
            If you provide a reply address, we will acknowledge receipt of a notice and communicate
            the outcome and review options without undue delay. If you disagree, select “Appeal a
            decision” and explain why you want a human review.
          </p>
        </>,
      ),
      section(
        'help',
        'Data requests and security',
        <p>
          Select “Privacy or data rights” for access, correction, objection or removal. For a
          security concern, describe the issue in general terms. Never send passwords, sign-in
          links, codes or API keys. The project inbox is monitored by {operator.name}. It is not an
          emergency service.
        </p>,
      ),
    ],
  },
}
