import type { Metadata } from "next";
import Link from "next/link";
import type { ReactNode } from "react";

export const metadata: Metadata = {
  title: "Privacy",
  description: "What canon stores about you, who can see it, and how to get it changed or deleted.",
};

// Public address for privacy requests. Keep this page in step with the code: what's stored
// (backend/db/src/schema.ts), what's public (backend/api/src/routes/users.ts) and who hosts it (docs/hosting.md).
const CONTACT = "canon.privacy@gmail.com";
const UPDATED = "6 December 2026";

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="mt-10">
      <h2 className="mb-3 mt-0 text-xl font-bold">{title}</h2>
      <div className="flex flex-col gap-3 text-[15px] leading-relaxed [&_p]:m-0 [&_ul]:m-0 [&_ul]:flex [&_ul]:list-disc [&_ul]:flex-col [&_ul]:gap-1.5 [&_ul]:pl-5">
        {children}
      </div>
    </section>
  );
}

export default function PrivacyPage() {
  const mail = <a href={`mailto:${CONTACT}`}>{CONTACT}</a>;
  return (
    <main className="mx-auto max-w-[720px] px-6 pb-16 pt-10">
      <h1 className="mb-3 mt-0 text-[30px] font-bold tracking-[-0.025em]">Privacy</h1>
      <p className="m-0 text-[15px] leading-relaxed text-muted">
        canon is a private beta run by a small team. This page says what we store about you, who can see it, and how to have it changed or
        deleted. Last updated {UPDATED}.
      </p>

      <Section title="What we store">
        <ul>
          <li>
            <strong>Your account:</strong> username, display name, email address, and your password, which is stored only as a secure hash. If you
            sign in with Google, Google shares your name, email address and profile picture with us.
          </li>
          <li>
            <strong>Your profile:</strong> bio, avatar colour, and settings such as your rating scale and spoiler-safe mode.
          </li>
          <li>
            <strong>What you log:</strong> each work&apos;s status, progress, rating, dates, platform and rewatches, plus your reviews, lists,
            favourites, likes and comments, and the people and franchises you follow.
          </li>
          <li>
            <strong>Sign-in sessions:</strong> for each device you&apos;re signed in on, the IP address and browser it signed in from, and when the
            session expires. We use this to keep you signed in and to spot misuse.
          </li>
          <li>
            <strong>Password resets:</strong> a one-time link that works for one hour.
          </li>
        </ul>
        <p>
          We don&apos;t use analytics or advertising trackers, and we don&apos;t sell or rent your data to anyone.
        </p>
      </Section>

      <Section title="Who can see it">
        <ul>
          <li>
            <strong>Public:</strong> your profile (username, display name, bio, avatar colour), every work you&apos;ve logged with its status,
            progress and rating, your favourites and lists, and the people you follow and who follow you. Public means anyone with the link, signed in or not.
          </li>
          <li>
            <strong>Shared logs:</strong> each log, with its review, appears in your diary and in your followers&apos; feeds unless you turn off
            &ldquo;Share to my followers&apos; feed&rdquo; when you save it. That keeps the log and its review to yourself, but the work still
            shows on your profile with its status and rating.
          </li>
          <li>
            <strong>Private:</strong> your email address, sessions and password are never shown to other people.
          </li>
          <li>
            <strong>Comments and likes</strong> you leave on someone else&apos;s log are visible to anyone who can see that log.
          </li>
        </ul>
      </Section>

      <Section title="Cookies and local storage">
        <p>
          canon sets one cookie: your sign-in session, which only canon can read and which expires a week after you last use the site. Signing in with Google also sets a short-lived cookie used only during that sign-in. Your
          light or dark theme is remembered in your browser&apos;s local storage and never leaves your device. We don&apos;t set any other
          cookies, and none of them track you, so there&apos;s no cookie banner.
        </p>
      </Section>

      <Section title="Services that handle your data">
        <p>We use these services to run canon. Each one handles only what it needs:</p>
        <ul>
          <li>
            <strong>Vercel</strong> hosts the website and API. Like any web host, it processes your IP address and the requests you make, and keeps
            short-lived server logs.
          </li>
          <li>
            <strong>Supabase</strong> hosts the database that stores everything listed above.
          </li>
          <li>
            <strong>Resend</strong> sends password-reset emails, so it receives your email address when you ask for one.
          </li>
          <li>
            <strong>Google</strong>, only if you choose to sign in with Google.
          </li>
          <li>
            <strong>Sentry</strong> receives error reports when something breaks, so we can fix it. We remove emails, names, usernames and
            review or comment text before a report is sent.
          </li>
          <li>
            <strong>TVmaze and Open Library</strong>: posters and covers load straight from their sites, so your browser sends them your IP
            address when it loads an image. See the <Link href="/credits">credits</Link>.
          </li>
        </ul>
        <p>These services may process data outside your country.</p>
      </Section>

      <Section title="How long we keep it">
        <p>
          We keep your data while you have an account. Sessions end when they expire or when you sign out, and reset links when they expire
          or are used. When you delete your account, everything logged with it is deleted too: entries, ratings, reviews, lists, favourites, likes, comments and follows. Copies may stay in our hosting
          providers&apos; backups for a short time before those are replaced.
        </p>
      </Section>

      <Section title="Your choices and rights">
        <ul>
          <li>
            You can change your profile, display name and settings at any time in <Link href="/settings">Settings</Link>, and edit or remove
            your logs.
          </li>
          <li>
            You can delete your account at the bottom of <Link href="/settings">Settings</Link>. It takes effect straight away and can&apos;t
            be undone.
          </li>
          <li>
            You can download a copy of your data from <Link href="/settings">Settings</Link> (&ldquo;Download your data&rdquo;). To have
            something corrected, or for anything the download doesn&apos;t cover, email {mail} from the address on your account. We&apos;ll
            reply within 30 days.
          </li>
          <li>You need to be at least 18 to make an account, or have a parent&apos;s or guardian&apos;s permission.</li>
        </ul>
      </Section>

      <Section title="Changes">
        <p>
          If we change how we use your data, we&apos;ll update this page and its date. For a big change, we&apos;ll tell you on the site or by
          email before it takes effect. Questions? Email {mail}.
        </p>
      </Section>
    </main>
  );
}
