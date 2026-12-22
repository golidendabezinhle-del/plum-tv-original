/**
 * Private audience analytics are intentionally unavailable in the public viewer
 * until the Cloudzet administrator session bridge is connected.
 *
 * Do not fall back to Supabase here: this hook is imported by shared playback
 * and catalogue components, so even a read-only analytics request must not
 * create a legacy backend dependency.
 */
export function usePrivateTitleViews(_titleId: string, _isAdmin: boolean): null {
  return null;
}

/**
 * Admin visibility is fail-closed until PLUM TV verifies the signed-in user
 * through Cloudzet 2.0. Never infer administrator access from client state.
 */
export function useAdminVisibility(): boolean {
  return false;
}
