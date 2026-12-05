/** Copy for the moderation dashboard "N users posted M photos" subtitle. */
export function formatUsersPostedLine(users: number, posts: number): string {
  const u = Math.max(0, Math.floor(Number(users) || 0));
  const p = Math.max(0, Math.floor(Number(posts) || 0));
  const userWord = u === 1 ? "user" : "users";
  const postWord = p === 1 ? "photo" : "photos";
  return `${u} ${userWord} posted ${p} ${postWord}`;
}