# Draft PR rules and queued review

Verify the branch and base in `FEATURES.json` before resuming. Start with the first item whose status is pending or blocked. If they are all done, check the handoff below.

## Progress

- Reviewed the existing site rules, form intake, public waitlist, and repository checks against the pipeline and shared agent skills guidance.
- Added draft PR rules, three site-specific review checks, and a disabled queued Codex review example.
- Added a Vercel preview exclusion for this exact draft branch so the review step can proceed without a deployment.
- Moved the existing changes onto current `main` and recorded that base. Verified the policy, resume checklist, inactive workflow YAML and Bash, and the exact branch-only preview exclusion.
- Ran the site's full CI suite on the refreshed base using local fixtures. All 23 checks passed, including lint, the production build, JSON-LD, form contracts, and the read-only public-route smoke.

## Next action

Verify the pushed head, open draft status, `ai` label, and deployment readback. Record them in the job report. Keep raw logs and sensitive data out of the repository.
