import type { Response } from "express";
import { Router, type IRouter } from "express";
import { getPhotoRetentionDays } from "../lib/photoRetention";

const router: IRouter = Router();

/** Public contact for privacy, data deletion, terms, and safety reports. */
const CONTACT_EMAIL = "samewaveripple@gmail.com";

const PAGE_CSS = `
  :root { color-scheme: light dark; }
  * { box-sizing: border-box; }
  body {
    margin: 0;
    padding: 32px 20px 80px;
    font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto,
      Oxygen, Ubuntu, Cantarell, sans-serif;
    line-height: 1.6;
    color: #111;
    background: #fff;
    max-width: 720px;
    margin-left: auto;
    margin-right: auto;
  }
  @media (prefers-color-scheme: dark) {
    body { background: #0b0d10; color: #e6e8eb; }
    a { color: #6cb4ff; }
    code { background: #1a1d22; }
  }
  h1 { font-size: 28px; margin: 0 0 4px; letter-spacing: -0.5px; }
  h2 { font-size: 18px; margin: 28px 0 8px; letter-spacing: -0.2px; }
  p, li { font-size: 15px; }
  .meta { color: #666; font-size: 13px; margin-bottom: 24px; }
  ul { padding-left: 20px; }
  li { margin: 4px 0; }
  code { padding: 1px 6px; border-radius: 4px; background: #f0f1f3; font-size: 13px; }
  .btn {
    display: inline-block;
    margin: 12px 0 8px;
    padding: 12px 20px;
    border-radius: 10px;
    background: #3a7dff;
    color: #fff !important;
    font-weight: 600;
    font-size: 15px;
    text-decoration: none;
  }
  .btn-secondary {
    background: transparent;
    color: #3a7dff !important;
    border: 1px solid #3a7dff;
    margin-left: 0;
  }
  hr { border: none; border-top: 1px solid #e5e7eb; margin: 32px 0; }
  @media (prefers-color-scheme: dark) {
    hr { border-top-color: #23262b; }
    .meta { color: #9aa1a8; }
  }
`;

const APP_NAME = "SameWave";

function layout(title: string, body: string, metaDescription?: string): string {
  const desc = metaDescription ?? `${title} for ${APP_NAME}.`;
  return `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <meta name="description" content="${desc.replace(/"/g, "&quot;")}" />
  <meta name="robots" content="index, follow" />
  <title>${title} — ${APP_NAME}</title>
  <style>${PAGE_CSS}</style>
</head>
<body>
${body}
</body>
</html>`;
}

function sendPublicHtml(res: Response, html: string): void {
  res.setHeader("Content-Type", "text/html; charset=utf-8");
  res.setHeader("Cache-Control", "public, max-age=300");
  res.send(html);
}

function buildPrivacyHtml(): string {
  const retentionDays = getPhotoRetentionDays();
  return layout(
    "Privacy Policy",
    `
  <h1>Privacy Policy</h1>
  <p class="meta">${APP_NAME} (the "App"). Last updated: December 2026.</p>

  <p>SameWave is an anonymous photo-matching app for adults. You share a moment,
  we look for someone whose photo feels similar, and a Ripple or a Wave can form.
  There are no public profiles and no usernames. We collect only what the App
  needs to run, we do not sell your data, and we do not use third-party
  advertising or tracking SDKs.</p>

  <h2>Adults only (18+)</h2>
  <p>SameWave is strictly for users aged 18 and over. We do not knowingly collect
  data from anyone under 18. If you believe someone under 18 has used the App,
  contact <a href="mailto:${CONTACT_EMAIL}">${CONTACT_EMAIL}</a> and we will
  delete the account and data.</p>

  <h2>What we collect</h2>
  <ul>
    <li><strong>Account sign-in via Clerk.</strong> You sign in with an email
      address (or Google, through Clerk). We use that email and the Clerk
      authentication ID only to sign you in and keep your account working.
      Your email and Clerk ID are never displayed to other users. SameWave has
      no public profiles and no usernames.</li>
    <li><strong>Photos you choose to upload.</strong> Only photos you pick or
      take in the App are sent to our server. EXIF and GPS metadata is stripped
      from the photo file. We store only the country code for matching — never
      precise GPS coordinates.</li>
    <li><strong>Optional short voice or audio notes.</strong> You can opt in to
      attach a short recording (about 10 seconds maximum) to a photo. Nothing
      is recorded unless you choose to record. The note is stored alongside the
      photo as personal data only. We do not extract a voiceprint or any other
      biometric identifier. The recording is deleted when the photo is deleted.</li>
    <li><strong>Feelings, topics, Ripples, Waves, and seen-photo history.</strong>
      We store the Feeling and topic you attach to a moment, the Ripples you
      send or receive, the Waves you form, and which photos you have already
      seen so we do not show them again.</li>
    <li><strong>Optional push notification token</strong>, only if you opt in
      to notifications.</li>
  </ul>

  <p>We may also derive theme and tags from a photo (for example "morning
  coffee" or "outdoors") so matching can work. We do not collect your contacts,
  calendar, or browsing history.</p>

  <h2>How we use it</h2>
  <ul>
    <li>To provide the App: sign-in, matching, Ripples, and Waves.</li>
    <li>To show your photo to other users in the matching feed, and to show
      you theirs. Other users may see your photo, Feeling, topic, country, and
      optional audio note. They never see your email, Clerk ID, or precise
      location.</li>
    <li>To remember photos you have already seen.</li>
    <li>To send a push notification when something happens in the App, if you
      opted in.</li>
    <li>To keep the service safe: review reports, remove content, and protect
      users.</li>
  </ul>

  <h2>Lawful basis (UK / EU GDPR)</h2>
  <ul>
    <li><strong>Contract</strong> — we process account, photo, matching, Ripple,
      and Wave data as needed to provide the service you signed up for.</li>
    <li><strong>Consent</strong> — optional audio notes and optional push
      notifications. You can skip audio, and you can turn notifications off.</li>
    <li><strong>Legitimate interest</strong> — safety and moderation, including
      reviewing reports and removing content that breaks our rules or the law.</li>
  </ul>

  <h2>Safety and moderation</h2>
  <p>You can report an inappropriate photo from inside the App. We review
  reports and may remove content or close an account. For illegal-content
  reports under the UK Online Safety Act or the EU Digital Services Act (DSA),
  contact <a href="mailto:${CONTACT_EMAIL}">${CONTACT_EMAIL}</a>.</p>

  <h2>How long we keep it</h2>
  <ul>
    <li>Photos that are not part of a Ripple or a Wave may be removed
      ${retentionDays} days after upload.</li>
    <li>Photos attached to a Ripple or a Wave stay while that Ripple or Wave
      exists, unless you remove the photo or delete your account.</li>
    <li>Optional audio is deleted when the photo is deleted.</li>
    <li>Account, Ripple, Wave, and seen-photo history stay while your account
      is open, then are deleted when you delete the account.</li>
  </ul>

  <h2>Your rights and deletion</h2>
  <ul>
    <li><strong>Remove a photo</strong> — delete any of your uploads from
      inside the App (Past moments).</li>
    <li><strong>Delete your account and data</strong> — use Delete account in
      the App, or email
      <a href="mailto:${CONTACT_EMAIL}">${CONTACT_EMAIL}</a>. You can also
      read the steps at <a href="/delete-account-data">/delete-account-data</a>.</li>
    <li><strong>Access, correction, restriction, objection, and portability</strong>
      — email us and we will respond as UK / EU GDPR requires.</li>
    <li><strong>Opt out of notifications</strong> — turn them off in the App
      or in your device settings at any time.</li>
  </ul>

  <h2>Security</h2>
  <p>Photos and metadata are transmitted over HTTPS and stored on managed cloud
  infrastructure. No system is perfectly secure, so do not upload anything you
  would not want another person using SameWave to see.</p>

  <h2>Changes</h2>
  <p>If we change this policy in any material way we will update the date at
  the top of the page and, where appropriate, surface a notice inside the App.</p>

  <h2>Contact</h2>
  <p>Questions, safety reports, or deletion requests:
  <a href="mailto:${CONTACT_EMAIL}">${CONTACT_EMAIL}</a></p>

  <hr />
  <p class="meta"><a href="/api/terms">Terms of Service</a> · <a href="/api/data-deletion">Delete your data</a></p>
  `,
    "Privacy Policy for SameWave. Adults only (18+). Last updated December 2026.",
  );
}

const TERMS_HTML = layout(
  "Terms of Service",
  `
  <h1>Terms of Service</h1>
  <p class="meta">${APP_NAME} (the "App"). Last updated: December 2026.</p>

  <p>By using SameWave you agree to these terms. If you do not agree, do not use the App.</p>

  <h2>Adults only (18+)</h2>
  <p>SameWave is strictly for users aged 18 and over. You must confirm that you
  are 18 or older before creating an account. If we learn that an account belongs
  to someone under 18, we will delete the account and data.</p>

  <h2>What SameWave is</h2>
  <p>SameWave is an anonymous photo-matching service. You upload a photo, we match it with photos from other users, and if you both choose to connect you can form a Ripple and then a Wave. There are no public profiles and no usernames.</p>

  <h2>Your photos and audio recordings</h2>
  <ul>
    <li>You must own the rights to every photo you upload, or have permission from the people in it.</li>
    <li>You give SameWave a worldwide, non-exclusive, royalty-free licence to host your photo and show it to other SameWave users for the purpose of matching. This licence ends when you delete the photo or it expires under our retention policy.</li>
    <li><strong>Removing a moment:</strong> if you remove an upload from Past moments, it stops being matched and any Ripples linked to it, including ones from other people, are cleared. Waves you've already made aren't affected and can't be removed this way. Use Undo wave for those.</li>
    <li>You agree not to upload photos or audio recordings containing: photos of other people without their consent, sexually explicit material, content depicting minors in any sexual context, hate speech, harassment, violence, illegal content, copyrighted material you do not own, scams, spam, advertising, usernames, social media handles, links, QR codes, or contact information.</li>
  </ul>

  <h2>Behaviour</h2>
  <p>Do not use SameWave to harass, threaten, or attempt to identify other users. Do not attempt to scrape, reverse-engineer, or overload the service. We may remove content and close accounts that violate these terms, with or without notice.</p>

  <h2>Reporting</h2>
  <p>Every photo can be reported from inside the App. Photos that exceed a moderation threshold are hidden automatically while we review. For illegal-content reports under the UK Online Safety Act or the EU Digital Services Act, contact <a href="mailto:${CONTACT_EMAIL}">${CONTACT_EMAIL}</a>.</p>

  <h2>Sharing Wave discoveries</h2>
  <p>When you share a Wave discovery from SameWave, the shared content may include both photos from that Wave, including the photo taken by the other person, together with the discovery text. By choosing to share, you agree to this and accept responsibility for where you share it.</p>
  <p>By taking part in a Wave, you agree that the other person in that Wave may share the discovery, including your photo, in this way. Shared content does not include your name, account details or exact location. Once a Wave is made, it stays until one of you uses Undo wave. Removing a moment clears its Ripples but doesn't remove a Wave. To stop a Wave and its discovery being shared, use Undo wave.</p>

  <h2>No guarantees</h2>
  <p>SameWave is provided "as is". We make no guarantee that matches will appear, that photos will be retained, or that the service will be available without interruption.</p>

  <h2>Liability</h2>
  <p>To the maximum extent permitted by law, SameWave and its operators are not liable for any indirect, incidental, or consequential damages arising from your use of the App.</p>

  <h2>Termination</h2>
  <p>You can stop using SameWave at any time by deleting your account in the App or uninstalling. We can suspend or terminate access for any user who breaches these terms.</p>

  <h2>Changes</h2>
  <p>We may update these terms; the "last updated" date above will reflect the most recent version. Continued use of the App after a change constitutes acceptance.</p>

  <h2>Contact</h2>
  <p><a href="mailto:${CONTACT_EMAIL}">${CONTACT_EMAIL}</a></p>

  <hr />
  <p class="meta"><a href="/api/privacy">Privacy Policy</a></p>
  `,
);

// Child Sexual Abuse and Exploitation (CSAE) Standards.
// Required by Google Play's Child Safety Standards policy for any app
// that hosts user-generated content. The published URL of this page
// (`https://<api-domain>/api/csae`) is what gets pasted into the Play
// Console "Link to your app's externally published standards against
// child sexual abuse and exploitation (CSAE)" field. Keep the URL
// stable — once the listing is approved, changing the path silently
// would invalidate the declaration and risk a takedown.
const CSAE_HTML = layout(
  "Child Safety Standards",
  `
  <h1>Child Safety Standards</h1>
  <p class="meta">SameWave (the "App"). Last updated: May 2026.</p>

  <p>SameWave has zero tolerance for child sexual abuse and exploitation (CSAE)
  and child sexual abuse material (CSAM). This page sets out the standards we
  follow to keep children safe on the App, how to report content that may
  violate these standards, and how we respond to those reports. It is published
  here so that users, regulators, and platform partners can review our
  commitments at a stable URL.</p>

  <h2>Our standards</h2>
  <ul>
    <li>The App is not directed at children. SameWave is strictly for users
      aged 18 and over. Our Terms of Service prohibit use by anyone under 18.</li>
    <li>It is strictly forbidden to upload, share, request, or solicit any
      content that sexualises, endangers, or exploits a child, including
      computer-generated or animated depictions of minors in a sexual
      context.</li>
    <li>It is strictly forbidden to use the App to contact, groom, lure, or
      attempt to sexually exploit a minor in any form.</li>
    <li>Any account or device found to upload such content, or to attempt
      contact with a minor for any of the above purposes, is permanently
      blocked from the service without warning, and the content is preserved
      where required by law for handover to the appropriate authority.</li>
  </ul>

  <h2>Reporting CSAE content or behaviour</h2>
  <p>You do not need an account to report. There are two ways to report
  suspected CSAE on SameWave:</p>
  <ul>
    <li><strong>In the App:</strong> every photo has a "Report" action in its
      detail view. Selecting it sends an immediate signal to our moderation
      pipeline. Three independent reports against the same photo automatically
      hide it from circulation pending review. You do not need to be the
      subject of the photo, or even a registered user, to report.</li>
    <li><strong>By email:</strong> anyone — user or non-user — can email
      <a href="mailto:${CONTACT_EMAIL}">${CONTACT_EMAIL}</a>
      with details of the content and, if possible, a screenshot or photo
      identifier. Please put "CSAE" in the subject line so it reaches us
      quickly. Reports are accepted in any language.</li>
  </ul>

  <h2>How we respond to reports</h2>
  <ul>
    <li>Reports flagged as CSAE are reviewed on a priority basis, ahead of
      other moderation queues.</li>
    <li>Where content appears to depict CSAM, it is removed from public view
      immediately and the uploading account/device is blocked.</li>
    <li>Apparent CSAM is reported to the National Center for Missing &amp;
      Exploited Children (NCMEC) via the CyberTipline, and to law-enforcement
      authorities in any other jurisdiction where reporting is required.
      Account and content metadata are preserved as evidence in line with
      applicable law.</li>
    <li>Where the report concerns a minor in physical danger, we escalate to
      local law enforcement directly.</li>
  </ul>

  <h2>Compliance with applicable laws</h2>
  <p>SameWave complies with all applicable child-protection laws in the
  jurisdictions where the App is distributed, including but not limited to the
  US 18 U.S.C. Section 2258A reporting obligations, the EU Digital Services Act, the
  UK Online Safety Act, and equivalent national legislation.</p>

  <h2>Compliance contact</h2>
  <p>For questions about these standards, requests from law enforcement, or
  press enquiries related to child safety, contact:
  <a href="mailto:${CONTACT_EMAIL}">${CONTACT_EMAIL}</a></p>

  <hr />
  <p class="meta"><a href="/api/privacy">Privacy Policy</a> · <a href="/api/terms">Terms of Service</a></p>
  `,
);

const ANDROID_PACKAGE = "echo.samewaveripple.app";

// Play Console "Data safety" → deletion URL must return 200 HTML without sign-in.
const DATA_DELETION_MAILTO = `mailto:${CONTACT_EMAIL}?subject=${encodeURIComponent("SameWave data deletion request")}`;

const DATA_DELETION_HTML = layout(
  "Delete your data",
  `
  <h1>Request deletion of your SameWave account and data</h1>
  <p class="meta">${APP_NAME} (Android package <code>${ANDROID_PACKAGE}</code>). Last updated: December 2026.</p>

  <p>SameWave is strictly for users aged 18 and over. Use this page to request
  deletion of your <strong>SameWave</strong> account and associated personal
  data (photos, optional audio notes, Ripples, Waves, votes, country, Clerk
  sign-in linkage, and push tokens). You do not need to stay signed in to read
  this page or submit a request.</p>

  <p><a class="btn" href="${DATA_DELETION_MAILTO}">Email a deletion request</a></p>
  <p class="meta">Opens your email app with our address and subject line pre-filled.</p>

  <h2>Option 1 — Delete some data (keep your account)</h2>
  <p>Signed-in users can remove individual photos in the App under
  <strong>Past moments</strong>. That deletes those photos from our servers
  without closing your account. See our <a href="/api/privacy">Privacy Policy</a>.</p>

  <h2>Option 2 — Delete your account and all associated data</h2>
  <p>Signed-in users can delete the account in the App from
  <strong>Account → Delete account</strong>. You can also email us to request
  complete deletion of your account and all data we hold about you:</p>
  <p><strong><a href="${DATA_DELETION_MAILTO}">${CONTACT_EMAIL}</a></strong></p>
  <p>Please use the subject line: <code>SameWave data deletion request</code>.
  Include the email you use to sign in (if helpful) so we can locate your
  account.</p>
  <p>We confirm receipt and complete verifiable requests within
  <strong>30 days</strong> (or longer only where the law requires). We may ask a
  short verification step to prevent fraudulent requests.</p>

  <h2>After deletion</h2>
  <p>Deleted data cannot be restored. We may retain minimal records where the law
  requires (for example safety or fraud investigations).</p>

  <h2>Contact</h2>
  <p>Questions: <a href="mailto:${CONTACT_EMAIL}">${CONTACT_EMAIL}</a></p>

  <hr />
  <p class="meta"><a href="/api/privacy">Privacy Policy</a> · <a href="/api/terms">Terms of Service</a></p>
  `,
  "How to request deletion of your SameWave account and associated data.",
);

export function sendPrivacyPage(res: Response): void {
  sendPublicHtml(res, buildPrivacyHtml());
}

export function sendDataDeletionPage(res: Response): void {
  sendPublicHtml(res, DATA_DELETION_HTML);
}

export function sendTermsPage(res: Response): void {
  sendPublicHtml(res, TERMS_HTML);
}

export function sendCsaePage(res: Response): void {
  sendPublicHtml(res, CSAE_HTML);
}

router.get("/privacy", (_req, res) => {
  sendPrivacyPage(res);
});

router.get("/terms", (_req, res) => {
  sendTermsPage(res);
});

router.get("/csae", (_req, res) => {
  sendCsaePage(res);
});

router.get("/data-deletion", (_req, res) => {
  sendDataDeletionPage(res);
});

// Play Console aliases — same HTML, stable for store crawlers.
router.get("/account-deletion", (_req, res) => {
  sendDataDeletionPage(res);
});
router.get("/delete-account-data", (_req, res) => {
  sendDataDeletionPage(res);
});
router.get("/delete-account", (_req, res) => {
  sendDataDeletionPage(res);
});

export default router;
