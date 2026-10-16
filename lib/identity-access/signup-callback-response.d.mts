export declare function signupCallbackResponse(
  requestUrl: string,
  state: 'verified' | 'invalid' | 'unavailable',
  canonicalAppUrl?: string,
): Response;
