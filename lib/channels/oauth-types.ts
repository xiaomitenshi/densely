/** Profile fields stored on channel_connections. Never includes a token. */
export type AccountProfile = {
  externalId: string;
  username: string;
  name: string | null;
  accountType: string | null;
  avatarUrl: string | null;
  followersCount: number | null;
  followsCount: number | null;
  mediaCount: number | null;
};

/** What we encrypt into channel_tokens.access_token. */
export type StoredCredential = {
  accessToken: string;
  refreshToken?: string;
};

export type ExchangeResult = {
  credential: StoredCredential;
  expiresAt: string | null;
  profile: AccountProfile;
};

export type RefreshResult = {
  credential: StoredCredential;
  expiresAt: string | null;
};

export class OAuthFailure extends Error {
  constructor(
    readonly code: "token_exchange" | "profile" | "refresh" | "reconnect_required" | "not_configured",
  ) {
    super(code);
    this.name = "OAuthFailure";
  }
}

export type OAuthProvider = {
  id: string;
  clientIdEnv: string;
  clientSecretEnv: string;
  /** Tooltip when the provider's own env vars are missing. */
  setupNote: string;
  pkce: boolean;
  /** Access tokens that last weeks. Short-lived ones refresh in the last few minutes. */
  longLived: boolean;
  /** Instagram and Threads reject a refresh until the token is this old. */
  minRefreshAgeMs?: number;
  configured(): boolean;
  authorizationUrl(input: {
    redirectUri: string;
    state: string;
    codeChallenge?: string;
    reconnect: boolean;
  }): string;
  exchange(input: { code: string; redirectUri: string; codeVerifier?: string }): Promise<ExchangeResult>;
  refresh(credential: StoredCredential): Promise<RefreshResult>;
};
