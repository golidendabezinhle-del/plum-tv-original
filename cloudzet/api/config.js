module.exports = (_req, res) => {
  res.setHeader("Cache-Control", "no-store");
  res.status(200).json({
    apiBaseUrl: process.env.CLOUDZET_API_URL || null,
    connection: process.env.CLOUDZET_API_URL ? "configured" : "not_configured"
  });
};
