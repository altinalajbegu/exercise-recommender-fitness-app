import { redirect } from 'next/navigation';

/**
 * Nutrition was cut (2026-12) to keep Stimulus focused on exercise
 * recommendation. Code lives in src/_archive/nutrition/. This route
 * redirects old links.
 */
export default function NutritionRedirect() {
  redirect('/');
}
