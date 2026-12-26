# Meta webhook

`/api/meta-webhook` receives Facebook Page and Instagram webhooks and emails one alert for each real inbound message or comment. `/api/meta-reply` lets a trusted assistant read recent DM history and send a reply through the Meta Graph API. Neither route changes a public page. They do not store customer messages in the repo, and they do not log message text or tokens.

This file lists environment variable names only. Do not put tokens, the app secret, or the SMTP password in git.

Production still goes live only by merging `codex/launch-candidate` into `main`. Do not deploy this with the Vercel CLI, and do not run a production deploy from this change. Meta's "Verify and save" button will fail until that deploy is live and `META_VERIFY_TOKEN` is set on the production project.

## Endpoint

`https://www.redranchdogs.com/api/meta-webhook`

Use the `www` host. The apex host redirects to `www`, and a redirect can drop Meta's POST body.

`vercel.json` already rewrites `/api/(.*)` to `/api/$1` before the `/(.*)` → `/index.html` SPA fallback, so this route is not served as the marketing site.

- `GET`: Meta's subscribe handshake. If `hub.mode` is `subscribe` and `hub.verify_token` matches `META_VERIFY_TOKEN`, the response is `200` with `hub.challenge` as plain text. Anything else is `403`.
- `POST`: The raw body is checked against `X-Hub-Signature-256` (HMAC SHA-256 of those exact bytes with `META_APP_SECRET`, compared with a timing-safe check). A bad signature is `401`. A valid signature returns `200`. When Vercel's request context can keep work alive after the response, the email is handed to `waitUntil` and the `200` is sent first. Otherwise the function sends the email, then returns `200`. Graph lookups time out after 1.5 seconds and SMTP after 4 seconds, so Meta is not left waiting on a hung call.

Handled events:

- `object: page` — `entry[].messaging[]` messages and postbacks, and `entry[].changes[]` where `field` is `feed`, `item` is `comment`, and `verb` is `add`.
- `object: instagram` — `entry[].messaging[]` DMs, and `changes` where `field` is `comments`.

Ignored: `message.is_echo`, reads, deliveries, reactions, and a sender id equal to `META_PAGE_ID` (default `102979444886196`), `IG_BUSINESS_ID`, or that webhook entry's own id. Repeats of the same message `mid` or comment id are skipped for the life of that warm function instance.

Each kept event emails `ALERT_TO`. The subject is `[RRD-DM] <Platform> <Sender name>`. Platform is `Facebook`, `Instagram`, `Facebook Comment`, or `Instagram Comment`. Comment names come from `from.name` or `from.username`. Messenger and Instagram DM names are loaded from the Graph API (`GET /{id}?fields=name` or `?fields=username,name`) with the Page token, a short timeout, and a fallback to the sender id. The plain-text body has platform, sender, sender id when present, comment id when present, America/Denver time, the message text (or the postback title or attachment types), and a link. DMs use `https://business.facebook.com/latest/inbox/all?asset_id=102979444886196`. Comments use `permalink_url` from the payload or from a Graph lookup, and that same inbox link when no permalink is available.

## Reply endpoint

`https://www.redranchdogs.com/api/meta-reply`

This route is for the assistant, not for Meta. Every request needs `Authorization: Bearer <META_REPLY_SECRET>`. A missing or wrong token is `401`. If `META_REPLY_SECRET` or `META_PAGE_ACCESS_TOKEN` is unset, the route returns `503`.

- `GET /api/meta-reply?platform=instagram|facebook&senderId=<id>&limit=<optional, default 10>` looks up that person's conversation on Page `META_PAGE_ID` (default `102979444886196`) and returns recent messages so the caller can see prior text and whether Red Ranch Dogs already replied. Facebook uses Graph `platform=messenger`. Instagram uses `platform=instagram`. `limit` may be 1 through 20.
- `POST /api/meta-reply` accepts JSON `{ platform, recipientId, commentId, text }`. `platform` is `instagram`, `facebook`, `instagram_comment`, or `facebook_comment`. DMs go to `POST /{pageId}/messages` with `messaging_type: RESPONSE`. Instagram comments go to `POST /{commentId}/replies`. Facebook comments go to `POST /{commentId}/comments`. Success is `{ ok: true, id, ... }`. A Graph failure is `{ ok: false, error, metaError }` with Meta's HTTP status when Meta returned one.

Graph calls use `META_GRAPH_API_VERSION` (default `v23.0`) and `META_PAGE_ACCESS_TOKEN`. Ids must match the same safe Graph id pattern as the webhook.

Logs are JSON with an event type and ids (`mid`, comment id, sender id, post id). They do not include message text, the verify token, the app secret, the Page token, or the SMTP password.

## Environment variables

Set these in the Vercel project. Production needs them for `www.redranchdogs.com`. This change does not set them.

| Name | Required | Notes |
| --- | --- | --- |
| `META_VERIFY_TOKEN` | yes | Same string you type into the Meta webhook form. Choose a long random value. |
| `META_APP_SECRET` | yes | App secret from App settings → Basic. Used only to check `X-Hub-Signature-256`. |
| `META_PAGE_ACCESS_TOKEN` | yes | Long-lived Page access token for Page `102979444886196`. Used for sender names, comment permalinks, conversation history, and replies. |
| `META_REPLY_SECRET` | yes, for replies | Long random bearer token for `/api/meta-reply`. Do not put it in git. |
| `META_GRAPH_API_VERSION` | no | Defaults to `v23.0`. |
| `META_PAGE_ID` | no | Defaults to `102979444886196`. Sender ids equal to this are ignored. |
| `IG_BUSINESS_ID` | no | Instagram professional account id. Sender ids equal to this are ignored. Set it so the business's own Instagram replies do not email you. |
| `ALERT_TO` | no | Defaults to `adam@redranchdogs.com`. |
| `ALERT_FROM` | no | Defaults to `SMTP_USER`. |
| `SMTP_HOST` | no | Defaults to `smtp.gmail.com`. |
| `SMTP_PORT` | no | Defaults to `465`. |
| `SMTP_USER` | yes | Google Workspace mailbox that sends the alert. |
| `SMTP_PASS` | yes | Google Workspace app password for that mailbox. Not the normal login password. |

`lib/send-alert.js` is the only module that talks to SMTP. Swap that module if the mailbox provider changes. It is not a public route. `api/meta-webhook.js` and `api/meta-reply.js` are the Meta functions.

Graph lookups use `https://graph.facebook.com/v23.0/`.

## Meta dashboard steps

Do these as the Facebook user that admins the Red Ranch Dogs Page and the `@redranchdogs` Instagram professional account. The Instagram account must be a professional account linked to that Page.

1. Open [https://developers.facebook.com/apps/](https://developers.facebook.com/apps/) and click **Create app**.
2. Create a **Business** type app. If the wizard asks for use cases first, choose the Messenger and Instagram use cases, then confirm the type is Business and not Consumer. Attach the Red Ranch Dogs business portfolio when asked. Name the app something like `Red Ranch Dogs Inbox Alerts`.
3. Add the **Webhooks**, **Messenger**, and **Instagram** products if they are not already on the app. Use **Add product** or **Set up** on each.
4. In the Vercel project, set `META_VERIFY_TOKEN` to a long random string. Do not put that string in git. Also set `META_APP_SECRET`, `META_PAGE_ACCESS_TOKEN`, `IG_BUSINESS_ID`, `SMTP_USER`, and `SMTP_PASS` before you expect live alerts. Setting the variables does not deploy this route. Verification in step 6 fails until the function is on `www.redranchdogs.com`.
5. Open **Webhooks**. Add a subscription for the **Page** object.
   - Callback URL: `https://www.redranchdogs.com/api/meta-webhook`
   - Verify token: the same string as `META_VERIFY_TOKEN`
6. Click **Verify and save** only after this route is deployed and `META_VERIFY_TOKEN` is set. Meta sends `GET` with `hub.mode=subscribe`, `hub.verify_token`, and `hub.challenge`. The endpoint answers with the challenge as plain text. A `403` before deploy means the route or the token is not live yet.
7. On that Page subscription, subscribe to `messages`, `messaging_postbacks`, and `feed`.
8. Add a second subscription for the **Instagram** object. Use the same callback URL and verify token. Subscribe to `messages` and `comments`.
9. Open the **Messenger** product settings. Connect the Facebook Page **Red Ranch Dogs**, Page id `102979444886196`. Generate a Page access token for that Page.
10. Connect the Instagram professional account **@redranchdogs** that is linked to that Page. In the Instagram product settings, add that account if the Page link did not attach it.
11. Create a long-lived Page access token and store it as `META_PAGE_ACCESS_TOKEN`:
    - In the Graph API Explorer, select this app and generate a User access token as a Page admin who can message and moderate the Page.
    - Grant the permissions in the next section. Meta's token dialog may also require `business_management` because Messenger lists it as a dependency of `pages_messaging`, `pages_show_list`, and `instagram_manage_messages`. Grant it when the dialog asks.
    - Open the Access Token Debugger and extend that User token so it is long-lived.
    - With the long-lived User token, query `GET /me/accounts` in the Explorer and copy the `access_token` on the row whose id is `102979444886196`. A Page token minted from a long-lived User token does not expire on the 60-day User-token timer. It stops working if the admin password changes, that admin loses access, or the grant is removed.
12. Open **App settings → Basic**. Copy the **App secret** into `META_APP_SECRET`.
13. Put the Instagram professional account id into `IG_BUSINESS_ID`. That id is the Instagram account id linked on the Page (`instagram_business_account`), or the `entry.id` on an Instagram webhook for `@redranchdogs`.
14. In Messenger settings, confirm the Page itself is subscribed to the app (the Page's webhook subscription, sometimes labeled **Add subscriptions**). Dashboard field checkboxes are not always the same as the Page `subscribed_apps` edge. The Page subscription needs `messages`, `messaging_postbacks`, and `feed`.
15. Create a Google Workspace app password for the `SMTP_USER` mailbox and set `SMTP_PASS`. Leave `SMTP_HOST` and `SMTP_PORT` unset unless you are not using `smtp.gmail.com` port `465`.
16. Send a Messenger message and an Instagram comment from an account that is not the Page, then confirm one email each. Echoes of the Page's own replies should not email.

Permissions to grant on the token:

- `pages_messaging`
- `pages_manage_metadata`
- `pages_read_engagement`
- `pages_show_list`
- `instagram_basic`
- `instagram_manage_messages`
- `instagram_manage_comments`
- `pages_manage_engagement` (needed to reply to Facebook comments)
- `pages_read_user_content` (needed to read Page comments)

`business_management` is not a substitute for that list. Meta documents it as a dependency of `pages_messaging`, `pages_show_list`, and `instagram_manage_messages`, so the grant dialog may require it as well.

The Conversations API can require Advanced Access before it returns threads with people who do not have a role on the app, Page, or Instagram account. If history lookup fails for public customers while send still works, that is a Meta access-level issue, not a missing website field.

## App Review

Checked against Meta's docs on December 4, 2026.

Standard Access is the right level for this app, and App Review is not required for the owner's own Page and Instagram account.

- Meta's Messenger Platform overview says App Review is required only if the app needs Advanced Access, and it is **not required if the app only sends and receives messages for your own Facebook Page**. The same page says Standard Access limits data to people with a role on the app or the Page, and Advanced Access is what extends access to everyone else.
- Meta's Instagram App Review table (updated June 30, 2026) lists "My app is only for a business I own or manage," with no login or with Facebook Login, at Standard Access, as **App Review: Not required**. The Instagram Platform overview says the same thing: if the app only serves an Instagram professional account you own or manage, Standard Access is all it needs. Advanced Access is for accounts you do not own or manage.
- A Business-type app is the setup this uses. Meta's developer FAQ says Business apps replaced the old Development/Live switch with those two access levels. Standard Access stays available for assets the business owns and for people with a role on the app. If the dashboard still shows **Development** mode, leave the app there while the only admins are your own accounts. That is enough for Page `102979444886196` and `@redranchdogs`. Do not switch a Consumer app to Live to try to unlock this Page.
- **Live mode does not replace App Review.** For an app that still has a Live switch, Live mode lets the public see the app, but permissions stay at Standard Access until each one is approved for Advanced Access. Advanced Access is what App Review grants. You need that review, and usually Business Verification, only if this app will manage a Page or Instagram account you do not own, or if people who are not admins of this app will connect their own accounts. This webhook does neither.
- Instagram's webhook docs say **Consumer** apps must be in Live mode before Meta will send live Instagram webhook notifications. That is a reason to keep this app a Business app. It is not a reason to submit App Review for your own account.
- Meta also notes that some features can be limited under Standard Access until Advanced Access is approved. If messages or comments from the public never arrive after the Page and Instagram fields are subscribed, Meta is applying the narrower "role users only" rule. The next step is App Review for Advanced Access on `pages_messaging`, `instagram_manage_messages`, and `instagram_manage_comments`, plus Business Verification if Meta asks for it. That is a dashboard change, not a code change.

The webhook still only receives events and sends email. Replies go through `/api/meta-reply` after the assistant has read the alert and, for DMs, the conversation history.

## Local check

```bash
npm run test:meta-webhook
npm run test:meta-reply
```

The tests use fake secrets only. They do not call Meta or send mail.
