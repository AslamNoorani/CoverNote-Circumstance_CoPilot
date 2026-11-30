# Interview Answers

Interview date: 2026-11-29

Answers and defaults are recorded in the user's words where available. Defaults are labeled so they are not mistaken for broker-confirmed requirements.

## You and your platform

- Platform name: Asked the agent to come up with a catchy name. Final name chosen: CoverNote & Circumstance, a subtle play on "pomp and circumstance" and insurance cover notes.
- Name and brokerage: "My name is Aslam, I don't have a brokerage name. So you can name it that is subtly humorous." Default chosen: Aslam & the Fine Print.
- Location: "Yes ON, Canada works." Recorded as Ontario, Canada.
- Team: "I do not know, build it with best judgement." Default: begin as a solo workflow, while keeping optional submission ownership available for future growth.

## Carriers and lines

- Carriers: Asked the agent to pick five Canadian carriers. Starter examples chosen: Aviva Canada, Intact Insurance, Wawanesa, Travelers Canada, and Northbridge Insurance. This is not a verified ranking. Confirm carrier appetite and contact details before use.
- Lines: "Lets do Property and commercial auto." Normalized to Property and Commercial Auto.
- New or renewal: "New business."

## Completeness rules

- Always-included documents: "I do not know." Suggested starter defaults: completed application; property schedule for Property; vehicle schedule for Commercial Auto.
- Loss runs: "I do not know." Suggested starter default: five years.
- Common gap: "I do not know." Suggested starter assumption: missing or insufficient loss-run years.
- Carrier-specific requirements: "i do not know." No carrier-specific rules are configured until confirmed.
- Score strictness: selected "Ready with a warning." Minor gaps may remain Ready with a warning; serious missing requirements need follow-up. Exact point weights and the definition of minor versus serious remain for planning approval.

## Current workflow

- Document location: "I do not know." Suggested assumption: documents arrive through email and local folders; the app keeps managed copies in a local workspace.
- Carrier replies: "email."
- Inbox: Selected both Outlook and Gmail, read-only.
- Client follow-up: Yes, draft a separate plain-language request to the client.
- Biggest time waster: "all of them."

## App behavior

- Feedback rules: Suggest new rules and ask for approval before adding them.
- Quote reminders: Yes, after seven days.
- Dashboard: Yes.
- Language: English.

## Model and demo

- Model API key: No key yet. Aslam later clarified: "The app should be able to use any API key provided by the broker for demo we don't need to use it. It can be synthetic data." Recorded intent: allow broker-supplied keys for supported providers, but do not require a key or use a live model in the synthetic demo. Provider APIs must be explicitly supported and tested; no secret is recorded here.
- Demo data: Yes, begin with made-up synthetic data.
- Inbox demo: Aslam later clarified: "for the purposes of demo we dont need to connect it, we just need a place for brokers to connect both google and outlook if needed." Recorded intent: show Google and Outlook connection entry points, but do not perform a live connection in the demo.
