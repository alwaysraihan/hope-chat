/**
 * Finds a link to a Hopenity post (post, feel or reel) inside free text, so a story or a message can show the post
 * itself. All of these are served by GET /api/v1/posts/:id, by public number or by post id.
 */
export type PostLink = {
  /** The link as written, without trailing punctuation. */
  url: string;
  postId: string;
  /** Text around the link, trimmed. */
  before: string;
  after: string;
};

// The character in front must be a break: "evilhopenity.com" or "other.com/?u=https://hopenity.com/post/1" is not ours.
const POST_LINK_RE =
  /(^|[\s([{<"'“‘:,।])((?:(?:https?|hopenity):\/\/)?(?:(?:www|m)\.)?hopenity\.com\/(?:post|post_id|feels?|reels?)\/([A-Za-z0-9_-]+)(?![A-Za-z0-9_-])(?:[/?#][^\s<>"']*)?)/i;

export function findPostLink(text: string | null | undefined): PostLink | null {
  if (!text) return null;
  const m = POST_LINK_RE.exec(text);
  if (!m) return null;
  const url = m[2].replace(/[.,!?;:)\]}।”’]+$/, '');
  const start = m.index + m[1].length;
  return {
    url,
    postId: m[3],
    before: text.slice(0, start).trim(),
    after: text.slice(start + url.length).trim(),
  };
}
