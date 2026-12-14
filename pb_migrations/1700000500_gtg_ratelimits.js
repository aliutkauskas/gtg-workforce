/// <reference path="../pb_data/types.d.ts" />
// Rate limits that survive a whole crew behind one site address (Wi-Fi or mobile NAT).
// Password guessing is stopped per account in main.pb.js (8 wrong passwords lock the email for 10 minutes).
migrate((app) => {
  const s = app.settings();
  s.rateLimits.enabled = true;
  s.rateLimits.rules = [
    { label: "*:auth", maxRequests: 60, duration: 60 },
    { label: "*:requestPasswordReset", maxRequests: 10, duration: 300 },
    { label: "*:confirmPasswordReset", maxRequests: 40, duration: 300 },
    { label: "/api/gtg/password", maxRequests: 20, duration: 60 },
    { label: "POST /api/gtg/setup", maxRequests: 5, duration: 60 },
    { label: "*:create", maxRequests: 60, duration: 10 },
    { label: "/api/batch", maxRequests: 3, duration: 1 },
    { label: "/api/", maxRequests: 600, duration: 10 },
  ];
  app.save(s);
}, (app) => {});
