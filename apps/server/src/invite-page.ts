/** Chat apps only make https links tappable, so an invitation opens this page, then the app. */
export function invitePage(code: string): Response {
  // `code` has been through parseRoomCode, so it only holds letters and digits.
  const html = `<!DOCTYPE html>
<html lang="en"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="robots" content="noindex">
<title>Chess Maddies invitation ${code}</title>
<style>
body{margin:0;min-height:100vh;display:grid;place-content:center;gap:16px;padding:24px;box-sizing:border-box;
background:#16201C;color:#F3EFE4;font:17px/1.5 system-ui,sans-serif;text-align:center}
h1{margin:0;font-size:26px}p{margin:0;color:#A9B8AE}
strong{font-size:40px;letter-spacing:6px;color:#F3EFE4}
a{display:block;padding:14px;border-radius:8px;background:#E5B45A;color:#241A06;font-weight:600;text-decoration:none}
</style></head><body>
<h1>You're invited to play chess</h1>
<a href="chess://join/${code}">Open the game</a>
<p>If the app doesn't open, choose Play online and enter this code:</p>
<strong>${code}</strong>
</body></html>`;
  return new Response(html, {
    headers: {
      'content-type': 'text/html; charset=utf-8',
      'content-security-policy': "default-src 'none'; style-src 'unsafe-inline'",
      'referrer-policy': 'no-referrer',
      'cache-control': 'no-store',
    },
  });
}
