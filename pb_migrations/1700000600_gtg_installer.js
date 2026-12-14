/// <reference path="../pb_data/types.d.ts" />
// A database that was started before the hardening build already holds PocketBase's own
// "installer" superuser (__pbinstaller@example.com). Migration 1700000400 counted it as a real
// superuser, skipped the locked one, and PocketBase kept printing its install link on every start.
// Here: count only real superusers, create the locked one when there is none, and remove the installer.
migrate((app) => {
  const INSTALLER = "__pbinstaller@example.com";
  let real = 0;
  try { real = app.countRecords("_superusers", $dbx.exp("email != {:e}", { e: INSTALLER })) } catch (_) {}
  if (!real) {
    const su = new Record(app.findCollectionByNameOrId("_superusers"));
    su.setEmail("locked-" + $security.randomString(10).toLowerCase() + "@invalid.local");
    su.setPassword($security.randomString(40));
    app.save(su);
  }
  let inst = null;
  try { inst = app.findAuthRecordByEmail("_superusers", INSTALLER) } catch (_) {}
  if (inst) app.delete(inst);
}, (app) => {});
