/// <reference path="../pb_data/types.d.ts" />
// Security hardening (14 Dec 2026):
// - uploads: only photos, PDFs and office/data files, at most 25 MB; files are read only through /_blob, which checks who may see them
// - forgotten-password links expire after 1 hour (welcome links are made separately and last 3 days)
// - tighter rate limits on sign-in, password change and first-run setup
// - a locked superuser with a random password, so no install link is printed in the logs
migrate((app) => {
  const files = app.findCollectionByNameOrId("files");
  const f = files.fields.getByName("file");
  f.mimeTypes = ["image/jpeg", "image/png", "image/webp", "image/gif", "image/heic", "image/heif", "application/pdf",
    "text/csv", "text/plain", "application/xml", "text/xml", "application/zip", "application/x-zip-compressed",
    "application/msword", "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
    "application/vnd.ms-excel", "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"];
  f.maxSize = 26214400; f.protected = true;
  files.viewRule = null; files.listRule = null;
  files.createRule = "@request.auth.id != ''";
  app.save(files);

  const users = app.findCollectionByNameOrId("users");
  users.passwordResetToken.duration = 3600;
  app.save(users);

  const s = app.settings();
  s.rateLimits.enabled = true;
  s.rateLimits.rules = [
    { label: "*:auth", maxRequests: 10, duration: 60 },
    { label: "*:requestPasswordReset", maxRequests: 5, duration: 300 },
    { label: "*:confirmPasswordReset", maxRequests: 10, duration: 300 },
    { label: "/api/gtg/password", maxRequests: 5, duration: 60 },
    { label: "/api/gtg/setup", maxRequests: 5, duration: 60 },
    { label: "*:create", maxRequests: 30, duration: 10 },
    { label: "/api/batch", maxRequests: 3, duration: 1 },
    { label: "/api/", maxRequests: 300, duration: 10 },
  ];
  app.save(s);

  let n = 0; try { n = app.countRecords("_superusers") } catch (_) {}
  if (!n) {
    const su = new Record(app.findCollectionByNameOrId("_superusers"));
    su.setEmail("locked-" + $security.randomString(10).toLowerCase() + "@invalid.local");
    su.setPassword($security.randomString(40));
    app.save(su);
  }
}, (app) => {});
