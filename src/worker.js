export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (url.pathname === '/google99395463ed3e6a01.html') {
      return new Response('google-site-verification: google99395463ed3e6a01.html', {
        headers: { 'content-type': 'text/html; charset=utf-8' },
      });
    }
    return env.ASSETS.fetch(request);
  },
};
