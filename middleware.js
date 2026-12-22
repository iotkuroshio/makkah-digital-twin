// Protects every page and file of the twin behind the login page.
export const config = {
  matcher: ['/((?!login\\.html|login\\.css|api/login|api/logout|api/upload|brand/|favicon).*)'],
};

const enc = new TextEncoder();
async function sign(secret, msg) {
  const key = await crypto.subtle.importKey('raw', enc.encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  const sig = await crypto.subtle.sign('HMAC', key, enc.encode(msg));
  return [...new Uint8Array(sig)].map(b => b.toString(16).padStart(2, '0')).join('');
}

export default async function middleware(request) {
  const secret = process.env.AUTH_SECRET;
  const cookie = request.headers.get('cookie') || '';
  const m = cookie.match(/(?:^|;\s*)mt_auth=([^;]+)/);
  if (secret && m) {
    const [user, exp, sig] = decodeURIComponent(m[1]).split('.');
    if (user && exp && sig && Number(exp) > Date.now() / 1000) {
      const good = await sign(secret, `${user}.${exp}`);
      if (good === sig) return; // logged in: continue to the page
    }
  }
  const url = new URL('/login.html', request.url);
  return Response.redirect(url, 302);
}
