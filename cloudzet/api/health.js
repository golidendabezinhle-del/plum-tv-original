export default function handler(_req, res) {
  res.setHeader("Cache-Control", "no-store");
  res.status(200).json({
    service: "PLUM CloudZet",
    status: "deployed",
    dashboard: "deployed",
    authentication: "Supabase Auth with PLUM TV administrator authorization",
    dataStore: "Supabase Postgres cloud records plus encrypted SD-card local database",
    syncFunction: "cloudzet-sync version 7 active",
    deviceSync: "not yet end-to-end verified on the Android device",
    remoteFileAccess: "not enabled; SD-card-only files require the phone to be online",
    productionIntegration: "read-only PLUM TV snapshot; no production writes",
    note: "Cloud metadata sync is configured. Android device sign-in and first sync still require owner verification."
  });
}
