import {test,expect} from '@playwright/test';
// API integration smoke only: never treat as authenticated journey or full certification.
// Start the local Next server separately with TALENT_ENABLED unset and QA-only variables.
for(const route of ['/api/talent/simulations','/api/talent/intelligence','/api/talent/development']) {
  test('global OFF denies '+route, async ({request})=>{
    const response=await request.get(route,{maxRedirects:0});
    expect(response.status()).toBe(404);
    expect(await response.text()).toContain('TALENT_DISABLED');
  });
}
