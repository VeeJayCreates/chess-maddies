/**
 * After Google, the browser hands control back to the app. Android browsers may refuse to open an app
 * without a tap, which would leave a page loading for ever, so there is a button as well.
 */
export function returnPage(target: string, ok: boolean): Response {
  const link = target.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;');
  const html = `<!DOCTYPE html>
<html lang="en"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="robots" content="noindex">
<meta http-equiv="refresh" content="0;url=${link}">
<title>Chess Maddies</title>
<style>
body{margin:0;min-height:100vh;display:grid;place-content:center;gap:16px;padding:24px;box-sizing:border-box;
background:#16201C;color:#F3EFE4;font:17px/1.5 system-ui,sans-serif;text-align:center}
h1{margin:0;font-size:26px}p{margin:0;color:#A9B8AE}
a{display:block;padding:14px;border-radius:8px;background:#E5B45A;color:#241A06;font-weight:600;text-decoration:none}
</style></head><body>
<h1>${ok ? 'Almost done' : "Sign-in didn't finish"}</h1>
<p>${ok ? 'Google has confirmed your account.' : 'Go back to the game to try again.'}</p>
<a href="${link}">Return to Chess Maddies</a>
</body></html>`;
  return new Response(html, {
    headers: {
      'content-type': 'text/html; charset=utf-8',
      'content-security-policy': "default-src 'none'; style-src 'unsafe-inline'; frame-ancestors 'none'",
      'referrer-policy': 'no-referrer',
      'cache-control': 'no-store',
    },
  });
}
