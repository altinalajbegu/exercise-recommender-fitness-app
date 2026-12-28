import { redirect } from 'next/navigation';

/**
 * Settings are now a subsection of the Profile tab. This route redirects
 * old links/bookmarks.
 */
export default function SettingsRedirect() {
  redirect('/profile');
}
