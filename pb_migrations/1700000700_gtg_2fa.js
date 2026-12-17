/// <reference path="../pb_data/types.d.ts" />
// Two-step sign-in (pb_hooks/gtg_2fa.js). Hidden fields on the login: no API returns them.
// PocketBase's own one-time-password, MFA and OAuth2 sign-ins stay off, so the password route with its code check is
// the only way in. Office logins are signed out once, so every one of them sets up two-step at the next sign-in.
migrate((app) => {
  const users = app.findCollectionByNameOrId("users");
  const add = (f) => { if (!users.fields.getByName(f.name)) users.fields.add(f) };
  add(new BoolField({ name: "mfaOn", hidden: true }));
  add(new BoolField({ name: "mfaWant", hidden: true }));
  add(new TextField({ name: "mfaSecret", hidden: true, max: 64 }));
  add(new TextField({ name: "mfaPending", hidden: true, max: 64 }));
  add(new TextField({ name: "mfaCodes", hidden: true, max: 2000 }));
  add(new NumberField({ name: "mfaLast", hidden: true, onlyInt: true }));
  users.otp.enabled = false; users.mfa.enabled = false; users.oauth2.enabled = false;
  app.save(users);
  app.findRecordsByFilter("users", "role = 'superadmin' || role = 'admin' || role = 'manager' || role = 'accountant'", "", 0, 0).forEach((r) => {
    if (!r.getBool("mfaOn")) { r.refreshTokenKey(); app.save(r) }
  });
}, (app) => {
  const users = app.findCollectionByNameOrId("users");
  ["mfaOn", "mfaWant", "mfaSecret", "mfaPending", "mfaCodes", "mfaLast"].forEach((n) => { const f = users.fields.getByName(n); if (f) users.fields.removeById(f.id) });
  app.save(users);
});
