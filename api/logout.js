module.exports = (req, res) => {
  res.setHeader('Set-Cookie', 'mt_auth=; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=0');
  res.statusCode = 302; res.setHeader('Location', '/login.html'); res.end();
};
