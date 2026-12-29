const CONTACT = 'vishaljaiswal.info@gmail.com';
const UPDATED = '29 December 2026';
const mail = `<a href="mailto:${CONTACT}">${CONTACT}</a>`;

/** Google Play asks for these at public addresses. They must match what the app and server really do. */
const PAGES: Record<string, { title: string; body: string }> = {
  privacy: {
    title: 'Privacy policy',
    body: `
<p>Chess Maddies is run by Vishal Jaiswal, India. Contact: ${mail}. We show no ads, use no analytics or trackers, and never sell your data.</p>
<h2>Playing offline</h2>
<p>Games against the computer, two-player games on one phone, lessons and puzzles stay on your phone. We receive nothing unless you sign in. If you do, the moves of games you won or drew against the computer are sent to our server to add up your points.</p>
<h2>Playing online without an account</h2>
<p>Your moves are sent to our server so your friend can see them. The room is deleted about an hour after the game ends, or after 24 hours without a move. If your opponent has an account, the finished game is kept in their history without identifying you. Points you earn are kept for up to a year under a scrambled code made on your phone, so you can claim them if you sign in later.</p>
<h2>If you create an account</h2>
<p>We store your email address and Google account ID, the username and picture you choose, your points and rating, and your online games. Your email is used only to sign you in, and only you can see it. People you play online see your username, picture and rating.</p>
<h2>The leaderboard and location</h2>
<p>Joining the leaderboard is optional. If you join, we store the city you choose. Other signed-in players see your username, picture, points and rating. Your city isn't shown, but people using "Nearby" will know you are in their area.</p>
<p>You can type your city instead of sharing a location. If you choose "Use my approximate location", your phone rounds its position to about 10 km before sending it. We use it once to suggest a city and don't store it. You can leave the leaderboard at any time.</p>
<h2>Reports</h2>
<p>If you report a player's name, we store who reported which name until it has been dealt with or either account is deleted.</p>
<h2>Who else handles data</h2>
<p>Cloudflare runs our server and database, and sees your internet address. We use that address briefly to limit abuse and don't store it. Google confirms who you are if you sign in with Google. Data is encrypted while it travels, and may be processed outside your country.</p>
<h2>How long we keep it</h2>
<p>Account data is kept until you delete your account. You stay signed in for up to 180 days.</p>
<h2>Deleting your data</h2>
<p>Use Account, Delete account in the app, or see <a href="/delete-account">how to delete your account</a>. You can also write to us to see or correct your data, or to complain.</p>
<h2>Children</h2>
<p>Accounts are for people aged 13 or over. If you are under 18, ask a parent or guardian first. If you believe a younger child has an account, write to us and we will delete it.</p>
<h2>Changes</h2>
<p>If this policy changes, the new version will be on this page with a new date.</p>`,
  },
  terms: {
    title: 'Terms of use',
    body: `
<p>These terms cover accounts and online play in Chess Maddies. By signing in, you agree to them and to the <a href="/privacy">privacy policy</a>.</p>
<h2>Names</h2>
<p>Don't choose a name that is hateful, sexual, threatening or abusive, that pretends to be someone else, or that gives away personal details. Other players can report a name from the leaderboard. A name that several players report is replaced with a random one. If yours was replaced by mistake, write to us.</p>
<h2>Fair play</h2>
<p>In rated games, use only your own ideas, not a chess engine or another person. Don't use extra accounts to gain points or rating, or try to disrupt the server. We may remove points, ratings or accounts that break these rules.</p>
<h2>Age</h2>
<p>You must be 13 or over to have an account. If you are under 18, ask a parent or guardian first.</p>
<h2>The app</h2>
<p>Chess Maddies is free software under the <a href="https://github.com/VeeJayCreates/chess-maddies">GPL-3.0 licence</a>, and nothing here limits the rights that licence gives you. The app and online service come without a guarantee, and online play may sometimes be unavailable.</p>
<h2>Contact</h2>
<p>Vishal Jaiswal, India: ${mail}</p>`,
  },
  'delete-account': {
    title: 'Delete your account',
    body: `
<p>This is for accounts in Chess Maddies, run by Vishal Jaiswal.</p>
<h2>In the app</h2>
<ol><li>Open Chess Maddies and tap the account button at the top.</li><li>Scroll down and tap <strong>Delete account</strong>.</li><li>Tap <strong>Delete</strong> to confirm. It happens at once.</li></ol>
<h2>Without the app</h2>
<p>Write to ${mail} from the email address you sign in with, with the subject "Delete my Chess Maddies account". We will delete it within 30 days.</p>
<h2>What is deleted</h2>
<p>Your email address, Google account ID, username, picture, points, rating, city and sign-ins.</p>
<h2>What is kept</h2>
<p>Finished online games stay in your opponents' history without your name or anything else that identifies you.</p>
<h2>Deleting some data only</h2>
<p>To remove just your city, open the leaderboard in the app and tap <strong>Leave the leaderboard</strong>. Your account stays.</p>`,
  },
};

export function infoPage(name: string): Response | null {
  const page = Object.hasOwn(PAGES, name) ? PAGES[name] : undefined;
  if (!page) return null;
  const html = `<!DOCTYPE html>
<html lang="en"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${page.title} - Chess Maddies</title>
<style>
body{margin:0 auto;max-width:680px;padding:32px 20px 64px;background:#16201C;color:#DDE3DC;font:17px/1.6 system-ui,sans-serif}
h1{margin:0;font-size:30px;line-height:1.2;color:#F3EFE4}h2{margin:28px 0 0;font-size:20px;color:#F3EFE4}p,ol{margin:8px 0 0}
small{color:#A9B8AE}a{color:#E5B45A;overflow-wrap:anywhere}
</style></head><body>
<h1>${page.title}</h1>
<small>Chess Maddies. Last updated ${UPDATED}.</small>${page.body}
</body></html>`;
  return new Response(html, {
    headers: {
      'content-type': 'text/html; charset=utf-8',
      'content-security-policy': "default-src 'none'; style-src 'unsafe-inline'; frame-ancestors 'none'",
      'referrer-policy': 'no-referrer',
      'cache-control': 'public, max-age=300',
    },
  });
}
