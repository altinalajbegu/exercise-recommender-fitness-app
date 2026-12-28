import { redirect } from 'next/navigation';

/**
 * The split editor now lives inside the Profile tab. This route redirects
 * old links/bookmarks.
 */
export default function SplitRedirect() {
  redirect('/profile');
}
