import { redirect } from 'next/navigation';

/**
 * History is no longer its own tab — past sessions are folded under the
 * Train home tab (`/`), below today's plan. This route redirects old links.
 */
export default function HistoryRedirect() {
  redirect('/');
}
