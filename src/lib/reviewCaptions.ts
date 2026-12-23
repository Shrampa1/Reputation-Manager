import { callFunction } from '@/lib/functions';

/** How the customer's name appears on the image and in captions. */
export type NameStyle = 'short' | 'full';

/** "Maria Khan" -> "Maria K." (short) — a public post shouldn't need a customer's full name. */
export function displayName(name: string, style: NameStyle) {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (style === 'full' || parts.length < 2) return parts.join(' ') || 'A happy customer';
  const last = parts[parts.length - 1].replace(/[^\p{L}]/gu, '');
  return last ? `${parts[0]} ${last[0].toUpperCase()}.` : parts[0];
}

/** Ready-made captions: always available, no AI needed. */
export function readyCaptions(review: { author_name: string; rating: number; content: string }, business: string, style: NameStyle) {
  const first = displayName(review.author_name, 'short').split(' ')[0];
  const who = displayName(review.author_name, style);
  const tag = `#${business.replace(/[^\p{L}\p{N}]/gu, '') || 'localbusiness'}`;
  return [
    `Thank you, ${first}, for the kind words! ⭐ We love hearing from our customers.`,
    `${review.rating === 5 ? 'Five stars' : 'Another great review'} from ${who} ⭐ Reviews like this are why we do what we do. 💙`,
    `What our customers say about ${business} ⭐\n\nThinking of getting in touch? We’d love to help.`,
    `Happy customer, happy us. Thanks ${first}! ${tag} #customerreview`,
  ];
}

/** Three captions written by AI (social-caption function). Throws with a message to show. */
export const aiCaptions = async (reviewId: string) => (await callFunction<{ captions: string[] }>('social-caption', { reviewId })).captions;
