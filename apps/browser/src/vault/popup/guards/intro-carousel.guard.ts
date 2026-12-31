/**
 * WatchDesk: upstream shows a four-slide tour with a "Create account" button before the first
 * sign-in. Vault accounts are issued to ICON staff, so nobody opening this extension should be
 * offered one: go straight to the login screen.
 */
export const IntroCarouselGuard = async () => true;
