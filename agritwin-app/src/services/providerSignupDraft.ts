export type ProviderSignupDraft = {
  username: string;
  email: string;
  password: string;
  passwordConf: string;
  privacyAccepted: boolean;
  securityAccepted: boolean;
};

let providerSignupDraft: ProviderSignupDraft | null = null;

export function setProviderSignupDraft(draft: ProviderSignupDraft) {
  providerSignupDraft = draft;
}

export function getProviderSignupDraft() {
  return providerSignupDraft;
}

export function clearProviderSignupDraft() {
  providerSignupDraft = null;
}
