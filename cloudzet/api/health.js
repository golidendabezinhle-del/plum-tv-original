export default function handler(_req, res) {
  res.setHeader("Cache-Control", "no-store");
  res.status(200).json({
    service: "PLUMTV Cloudzet",
    status: "preview",
    dashboard: "ready",
    authentication: "not_configured",
    dataStore: "not_configured",
    phoneStorageNode: "not_paired",
    note: "No PLUM TV records are connected or modified by this preview."
  });
}
