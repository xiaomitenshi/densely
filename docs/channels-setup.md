# Connecting channels

Zensely connects a channel by sending the signed-in user through that platform's OAuth flow, then storing the account name and an encrypted credential. The browser never receives the token. Profile rows live in `channel_connections`. The ciphertext lives in `channel_tokens`, which is granted only to `service_role`.

Instagram is the first flow. Threads, YouTube, LinkedIn, X, and TikTok use the same pattern and stay on **Needs setup** until their env vars (and the shared server secrets below) are present. Every other channel in the directory is documented here and also shows **Needs setup**, because its connect flow is not built.

This migration was **not** applied to the live Supabase project. Apply `supabase/migrations/20261214120000_channel_connection_grants.sql` yourself before connecting anything other than Instagram. The live database already has the Instagram-only tables. The migration revokes `anon`'s privileges on `channel_connections`, keeps tokens off the client roles, and allows the other platform ids.

## Shared server secrets

Put these in `.env.local` for local dev (gitignored) and in the production host's environment. Names match `.env.example`.

| Variable | Purpose |
| --- | --- |
| `SUPABASE_SECRET_KEY` | Server-side Supabase key (or legacy `SUPABASE_SERVICE_ROLE_KEY`). Used only to write and refresh credentials. |
| `CHANNEL_TOKEN_ENCRYPTION_KEY` | 32-byte key, standard base64 (`openssl rand -base64 32`). Encrypts credentials and signs the OAuth `state` cookie. |
| `OAUTH_REDIRECT_BASE_URL` | Optional. Public origin with no trailing slash, for example `https://app.example.com`. Leave unset locally so redirect URIs use the request origin. The value must be the origin that receives the callback, or the state cookie will not match. |

Copy `NEXT_PUBLIC_SUPABASE_URL` and `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` from the Supabase API settings as well. Those two are already required for sign-in.

Long-lived tokens are refreshed by `refreshStoredCredential` in `lib/channels/refresh.ts`. Call it before a publish. Instagram and Threads tokens last about 60 days, can be refreshed after 24 hours, and cannot be refreshed once they expire.

## Why Instagram Login

Publishing uses the **Instagram API with Instagram Login** (Business Login for Instagram), not Facebook Login for a Page-linked Instagram account.

Instagram Login is the smaller path that still supports posting:

- The person signs in with the Instagram professional account (Business or Creator). No Facebook Page has to be linked.
- The app receives an Instagram user token and calls `graph.instagram.com`.
- Posting needs `instagram_business_basic` and `instagram_business_content_publish`.

Facebook Login for the same publish API needs a Facebook Page linked to the Instagram professional account, a Page access token, `pages_read_engagement`, and sometimes `ads_management` / `ads_read` when the Page role comes from Business Manager. That is a second product and a Page picker. We did not build it.

Sources:

- [Instagram API with Instagram Login](https://developers.facebook.com/documentation/instagram-platform/instagram-api-with-instagram-login) (no Facebook Page required)
- [Content publishing](https://developers.facebook.com/documentation/instagram-platform/content-publishing) (login types, hosts, and permissions side by side)
- [Business Login for Instagram](https://developers.facebook.com/documentation/instagram-platform/instagram-api-with-instagram-login/business-login) (authorize, code exchange, 60-day token, refresh)
- [Get started](https://developers.facebook.com/docs/instagram-platform/instagram-api-with-instagram-login/get-started) (`/me` fields, Graph `v27.0`)

The older scope names `business_basic` and `business_content_publish` were deprecated on 27 January 2025. The app requests the `instagram_business_*` names only.

## Create the Meta app

1. Open [Meta for Developers](https://developers.facebook.com/apps/) and create an app. Steps below follow [Create a Meta app for the Instagram API](https://developers.facebook.com/documentation/instagram-platform/create-an-instagram-app).
2. If Meta asks you to connect a business, you can do it now or later under **App settings → Basic**. A verified business is required before the app can be published. It is not required to test with your own account.
3. Choose the **Other** use case, then the **Business** app type. Instagram cannot be added to a consumer app.
4. Name the app and set the contact email.
5. On the app dashboard, find the **Instagram** product and click **Set up**. That adds **API setup with Instagram login**.

## Instagram business login settings

1. In the app, open **Instagram → API setup with Instagram login → 3. Set up Instagram business login**.
2. Add the OAuth redirect URI and save. Add every origin you use. The URI must match exactly, including scheme, host, port, path, and trailing slash. Meta sometimes stores a trailing slash you did not type, so re-open the list and copy what was saved. Our callback has **no** trailing slash:

   - Local: `http://localhost:3000/api/channels/instagram/callback`
   - Production: `https://YOUR_DOMAIN/api/channels/instagram/callback`

   If the form rejects `http://localhost`, use an https tunnel, set `OAUTH_REDIRECT_BASE_URL` to that origin, and register `https://TUNNEL/api/channels/instagram/callback` instead.
3. The same form asks for a deauthorize callback and a data deletion URL. Those are Meta's requirements for the product. This repo does not implement those endpoints. Disconnect inside Zensely deletes the stored credential. If Meta will not save the redirect list without those two fields, point them at a URL you control and replace them when you add the callbacks.
4. Open **Business login settings** and copy the **Instagram App ID** and **Instagram App Secret**. Paste them into `INSTAGRAM_APP_ID` and `INSTAGRAM_APP_SECRET`. Do not use the Facebook App ID from **App settings → Basic** unless you have confirmed it is the same value. The login docs call for the Instagram App ID shown on the business login settings screen.

Permissions requested by the connect button:

- `instagram_business_basic`
- `instagram_business_content_publish`

Messages and comments are not requested.

## Use it in development, before App Review

[App Review](https://developers.facebook.com/documentation/instagram-platform/app-review) is **not** required when the app only serves Instagram professional accounts you own or manage (Standard Access), including accounts you add as testers. It **is** required, with Advanced Access, when the app will connect accounts you do not own (a tech provider serving other businesses).

Until the app is published:

1. Switch the Instagram account to a professional account: Instagram → **Settings → Account type and tools → Switch to professional account**, then Business or Creator.
2. The account should be public while you are generating tokens and accepting tester access.
3. In the Meta dashboard, add that Instagram account under **Instagram → API setup with Instagram login**, and also under **App roles → Roles** as an Instagram Tester if that role is separate in your dashboard. Admins and developers of the app can already complete login.
4. Accept the tester invite on Instagram. Meta's current copy is **Settings → Website permissions → Apps and websites → Tester invites**. The label moves; look for tester invites under Apps and websites.
5. Restart the Next.js server so it reads the new env vars. Open **Channels** and choose **Connect** on Instagram. You should land on Instagram's authorization window (Facebook Login is hidden). After you allow access, Zensely stores the username and a long-lived token (about 60 days).
6. **Reconnect** runs the same flow with `force_reauth=true`. **Disconnect** deletes the row and the credential.

A cancelled login returns to `/channels?error=access_denied`. Other failures use a short `error` code. The page maps those codes to a sentence and does not show the raw provider message.

## Go live

From the [App Review](https://developers.facebook.com/documentation/instagram-platform/app-review) table:

| Who the app serves | Access | App Review |
| --- | --- | --- |
| Only a business you own or manage | Standard | Not required |
| Other businesses (tech provider) | Advanced | Required |

To publish for other businesses:

1. Complete [business verification](https://developers.facebook.com/docs/development/release/business-verification) and connect that business under **App settings → Basic**. The create-app guide requires a verified business before the app can be published.
2. In **Instagram → API setup with Instagram login**, open **Complete app review** and continue to App Review.
3. Request Advanced Access for `instagram_business_basic` and `instagram_business_content_publish`. Meta asks for a description of the use case, a screencast of each permission, and login instructions for the reviewer. Web is the platform that supports Instagram Login.
4. Make at least one successful API call with each permission before asking for Advanced Access, which the review form calls out.
5. Switch the app to Live only after the review you need is approved. Standard Access for your own account can stay in development.

Content publishing itself (creating a media container, then `media_publish`) is a later step. The connect flow only stores the token that those calls will use. See the [content publishing guide](https://developers.facebook.com/documentation/instagram-platform/content-publishing).

## Other implemented channels

Each of these shows **Connect** only when its two env vars are set and the shared secrets above are set. Redirect URI shape is the same, with the platform id in the path: `/api/channels/{id}/callback`. Register that exact URI on the developer app. Local and production origins are both required if you use both.

### Threads

Meta app created with the Threads use case. Use the **Threads** app id and secret, not the Facebook app id.

- Env: `THREADS_APP_ID`, `THREADS_APP_SECRET`
- Scopes: `threads_basic`, `threads_content_publish`
- Docs: [Get access tokens](https://developers.facebook.com/documentation/threads/get-started/get-access-tokens-and-permissions), [long-lived tokens](https://developers.facebook.com/docs/threads/get-started/long-lived-tokens)
- Testers can grant permissions before App Review. Other users need the permissions approved and the app published. Long-lived tokens last 60 days and refresh after 24 hours (`th_exchange_token`, `th_refresh_token`).

### YouTube

Google Cloud OAuth client (Web application), YouTube Data API enabled.

- Env: `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`
- Scopes: `youtube.upload` and `youtube.readonly`
- Docs: [OAuth for web server apps](https://developers.google.com/youtube/v3/guides/auth/server-side-web-apps), [YouTube authorization](https://developers.google.com/youtube/data/guides/authentication)
- The request uses `access_type=offline` and `prompt=consent` so Google returns a refresh token. The Google account needs a YouTube channel or the profile step fails.

### LinkedIn

An app on the [LinkedIn Developer Portal](https://www.linkedin.com/developers/apps), Auth tab, with the redirect URL added (LinkedIn requires `https` for redirect URLs).

- Env: `LINKEDIN_CLIENT_ID`, `LINKEDIN_CLIENT_SECRET`
- Scopes: `openid`, `profile`, `w_member_social`
- Docs: [Authorization code flow](https://learn.microsoft.com/en-us/linkedin/shared/authentication/authorization-code-flow), [refresh tokens](https://learn.microsoft.com/en-us/linkedin/shared/authentication/programmatic-refresh-tokens)
- Add the **Share on LinkedIn** product or `w_member_social` is rejected. Access tokens last about 60 days. A refresh token is only returned for apps LinkedIn has enabled for programmatic refresh; otherwise the member reconnects. This connects the member, not a Company Page. Posting as an organization needs the Community Management API, which is a separate approval and is not part of this flow.

### X

An app in the [X developer portal](https://developer.x.com/) with OAuth 2.0 and user authentication. Confidential client (client id and secret). Audience posting needs user-context access to both the media upload and post creation endpoints, and sufficient X API credits.

- Env: `X_CLIENT_ID`, `X_CLIENT_SECRET`
- Scopes: `tweet.read`, `tweet.write`, `users.read`, `offline.access`, `media`
- Reconnect accounts authorized before the `media` scope was added. Audience uploads a reviewed PNG via [Upload Media](https://docs.x.com/x-api/media/upload-media), then attaches it via [Create Post](https://docs.x.com/x-api/posts/create-post).
- The flow is OAuth 2.0 authorization code with PKCE (S256). The code verifier stays in the httpOnly cookie. Token URL is `https://api.x.com/2/oauth2/token`. The official reference is the [X OAuth 2.0 user access token](https://docs.x.com/resources/fundamentals/authentication/oauth-2-0/user-access-token) guide (the site refused an automated fetch while this was written; the endpoints match that guide).

### TikTok

A Login Kit app at [TikTok for Developers](https://developers.tiktok.com/). Redirect URIs must be `https` (TikTok's web guide rejects plain http).

- Env: `TIKTOK_CLIENT_KEY`, `TIKTOK_CLIENT_SECRET`
- Scopes: `user.info.basic`, `video.publish`
- Docs: [Login Kit for Web](https://developers.tiktok.com/doc/login-kit-web), [user access tokens](https://developers.tiktok.com/doc/oauth-user-access-token-management)
- Web login does not use PKCE. The token endpoint is `POST https://open.tiktokapis.com/v2/oauth/token/`. Refresh tokens rotate: the new refresh token replaces the stored one. Content posting still has to pass TikTok's app review before accounts you do not own can grant `video.publish`.

## Channels without a connect flow

These show **Needs setup**. The note on the tile is the short version.

| Channel | What you need before a connect flow can exist |
| --- | --- |
| Facebook | A Meta app with Facebook Login, then a Page access token (`pages_show_list`, `pages_manage_posts`, `pages_read_engagement`). The user may admin more than one Page, so this needs a Page picker. It is not the same single-account exchange as Instagram Login. |
| Pinterest | A Pinterest developer app and OAuth redirect URIs. Trial access is limited until Pinterest approves the app. |
| Reddit | A Reddit "web app" from [reddit.com/prefs/apps](https://www.reddit.com/prefs/apps) (client id and secret), scopes such as `identity` and `submit`. |
| Bluesky | An AT Protocol OAuth client, or an app password. Not the same redirect flow as the channels above. |
| Mastodon | An application registered on the specific instance. There is no single global Mastodon app. |
| Tumblr | A Tumblr app. Tumblr uses OAuth 1.0a (consumer key and secret). |
| Snapchat | A Snap Kit or Marketing API app from the Snap developer portal. |
| Twitch | A Twitch application (client id and secret) from [dev.twitch.tv](https://dev.twitch.tv/). |
| WhatsApp | WhatsApp Business Platform (Meta). Access is a system user token, not this connect button. |
| Telegram | A bot token from BotFather. Channels and bots are not this OAuth flow. |
| Discord | A Discord application. Servers are added with a bot invite. |
| LINE | A LINE Login channel (channel id and secret) from the LINE developers console. |
| KakaoTalk | A Kakao developers app with Kakao Login (REST API key). |
| WeChat | A WeChat Official Account (AppID and AppSecret). |
| Weibo | A Weibo open-platform app (App Key and App Secret). |
| Xiaohongshu | A Xiaohongshu open-platform partner app. |
