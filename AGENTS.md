# Red Ranch Dogs Website Agent Instructions

## Draft PR conventions

- Open every PR as a DRAFT. Add the `ai` label and note in the PR body if the label must be created. Agents never merge or deploy.
- Run the repo's build, test, and lint commands, or the closest existing checks, before pushing. Record checks you skip and why.
- Keep PRs small. Write a short report with the changes, checks, and any open decisions.
- Keep secrets, `.env` files, and customer contact data out of commits and output. Use no em dashes in committed text or reports.
- Use this file for repo-wide rules. For a sub-app with its own `AGENTS.md`, the closest file takes precedence within that scope.
- For a long job, copy [FEATURES.json](templates/FEATURES.json) and [PROGRESS.md](templates/PROGRESS.md) into private task notes. Update both after each step and read them before resuming.

## Code Review Rules

- Preserve the `submissionId` handoff and fallback behavior in `api/forms.js` and `scripts/website-bridge-apps-script.js`. Use `npm run check:form-contract` and `npm run test:forms` with local fixtures. Keep live submissions, Sheet writes, and email sends behind Adam's approval.
- Preserve the explicit public field projection and active, visible row filter in `api/waitlist.js`. Use synthetic rows for review and keep private family notes, contact details, and payment data out of public JSON and responses.
- Keep hidden and private profiles out of public routes and crawler files. Use `npm run check:source` and `npm run verify:routes` locally when changing route, redirect, or visibility rules.

Leave formatting and style to existing CI.

This is the public Red Ranch Dogs website project.

Use the shared Red Ranch ecosystem and agent operating model:

- `/Users/adamdietlein/Documents/New project/red-ranch-ecosystem-architect/RED_RANCH_AGENT_OPERATING_MODEL.md`
- `/Users/adamdietlein/Documents/New project/red-ranch-ecosystem-architect/AGENT_REGISTRY.md`
- `/Users/adamdietlein/Documents/New project/red-ranch-ecosystem-architect/DATA_ACCESS_MATRIX.md`
- `/Users/adamdietlein/Documents/New project/red-ranch-ecosystem-architect/AUTOMATION_APPROVAL_MATRIX.md`
- `/Users/adamdietlein/Documents/New project/red-ranch-ecosystem-architect/WEEKLY_ECOSYSTEM_BRIEF_SPEC.md`
- `/Users/adamdietlein/Documents/New project/red-ranch-ecosystem-architect/INFRASTRUCTURE_AND_OPERATIONS_BASELINE.md`
- `/Users/adamdietlein/Documents/New project/red-ranch-ecosystem-architect/BROWSER_TOOLING_POLICY.md`
- `/Users/adamdietlein/.codex/skills/red-ranch-ecosystem/SKILL.md`

## Approval Friction

The release instructions in this section and Commit Hygiene apply to Adam and authorized human maintainers.

Do not ask for repeated approval during normal local website development once Adam has asked for the task. Safe local file reads, code edits, local tests/builds, and preview checks can proceed to a natural checkpoint.

Still ask for explicit approval before production deploys, DNS or GoDaddy changes, Vercel settings, env vars/secrets, source sheet mutations, Google Drive changes, payment/email/ad settings, destructive actions, or changes that affect live website behavior outside the requested scope.

For a verified routine pregnancy-status or related public-wording update, Adam's explicit instruction to publish authorizes the matching Website Hub mirror update, required checks, and normal `codex/launch-candidate` to `main` deployment without another confirmation. Changes to pricing or policy, uncertain reproductive facts, and broader website changes still require explicit review.

Browser tooling: use the Codex in-app browser for local/public website QA. Use Chrome with the Codex Chrome extension for logged-in Vercel, GoDaddy, Google, Meta, Amazon, or other account dashboards.

## Ownership

The website owns:

- public marketing pages
- public forms
- approved public puppy/litter/parent display
- landing page implementation
- website deployment behavior

The website should not own:

- CRM lead state
- family records
- applications beyond form submission
- waitlist decisions
- payments
- puppy-family matching
- Breeding Ops barn records

## Commit Hygiene

1. Regenerated `docs/*.md` files always commit separately with message `Regenerate review docs`.
2. Data-only `src/data/*.json` changes commit separately from logic changes.
3. Every code commit message names the task or fix.
4. Production deploys happen ONLY by merging `codex/launch-candidate` into `main` and pushing. Never deploy via CLI `--prod`. Day-to-day work continues on `codex/launch-candidate`; merging to `main` is the act of going live and requires Adam's approval.

## Agent Rules

Website agents should start read-only.

Allowed early agent work:

- page QA
- form checks
- broken link checks
- sitemap/canonical/redirect checks
- source sheet sync status checks
- analytics implementation checks
- UTM/source attribution checks through website forms
- landing page recommendations

Do not let an agent edit the live website, source sheets, DNS, domains, Vercel aliases, production env vars, or tracking settings without explicit approval.

Marketing Engine may recommend website changes. This website project implements approved changes.

Analytics boundary:

- This website currently uses Vercel Web Analytics.
- Website form submissions include UTM/source fields when present.
- Website owns analytics/tracking implementation.
- Marketing Engine owns analytics interpretation and campaign reporting.
- CRM owns lead outcomes and lead-quality attribution.
- Do not treat Vercel Analytics events as lead records.

## Planned Integrations

Phase 3: the Drive-to-YouTube pipeline project should write a handoff file mapping litter slug -> playlist URL; the website build reads it so new litters get video sections automatically with no manual pasting. Cross-project handoff requires Adam's approval.
