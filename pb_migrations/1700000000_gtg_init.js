/// <reference path="../pb_data/types.d.ts" />
migrate((app) => {
  // Logins: role plus links to a worker or a client user. Nobody can sign up or edit their own role.
  const users = app.findCollectionByNameOrId("users");
  users.fields.add(new SelectField({ name: "role", required: true, maxSelect: 1, values: ["superadmin", "admin", "manager", "accountant", "client", "worker"] }));
  users.fields.add(new TextField({ name: "workerId" }));
  users.fields.add(new TextField({ name: "cuserId" }));
  users.fields.add(new TextField({ name: "clientId" }));
  users.fields.add(new BoolField({ name: "disabled" }));
  users.listRule = null; users.viewRule = null; users.createRule = null; users.updateRule = null; users.deleteRule = null;
  users.authRule = "disabled = false";
  app.save(users);

  // All app data: one record per document. Only the server hooks read and write it.
  const docs = new Collection({
    type: "base", name: "docs",
    listRule: null, viewRule: null, createRule: null, updateRule: null, deleteRule: null,
    fields: [
      { name: "col", type: "text", required: true, max: 40 },
      { name: "key", type: "text", required: true, max: 120 },
      { name: "data", type: "json", maxSize: 4000000 },
      { name: "updated", type: "autodate", onCreate: true, onUpdate: true },
    ],
    indexes: ["CREATE UNIQUE INDEX idx_docs_col_key ON docs (col, key)", "CREATE INDEX idx_docs_col ON docs (col)"],
  });
  app.save(docs);

  // Uploaded files (photos, PDFs, tickets). Protected: served only to signed-in users.
  const files = new Collection({
    type: "base", name: "files",
    listRule: null, viewRule: "@request.auth.id != ''", createRule: "@request.auth.id != ''", updateRule: null, deleteRule: null,
    fields: [
      { name: "file", type: "file", required: true, maxSelect: 1, maxSize: 26214400, protected: true },
      { name: "owner", type: "text" },
    ],
  });
  app.save(files);

  const s = app.settings();
  s.meta.appName = "GTG Workforce";
  s.backups.cron = "0 3 * * *";
  s.backups.cronMaxKeep = 14;
  s.rateLimits.enabled = true;
  s.trustedProxy.headers = ["X-Forwarded-For"];
  s.trustedProxy.useLeftmostIP = false;
  app.save(s);
}, (app) => {
  for (const n of ["docs", "files"]) { try { app.delete(app.findCollectionByNameOrId(n)) } catch (_) {} }
});
