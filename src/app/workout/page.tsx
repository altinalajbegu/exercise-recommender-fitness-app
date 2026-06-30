import { redirect } from 'next/navigation';

/**
 * The workout flow now lives on the Train home tab (`/`). This route is
 * kept only to redirect any old links/bookmarks.
 */
export default function WorkoutRedirect() {
  redirect('/');
}
