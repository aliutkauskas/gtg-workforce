/// <reference path="../pb_data/types.d.ts" />
// Read-only logins (Alan, 18 Dec 2026): an outside accountant can see the books and download the year-end pack but
// can't change anything. Set by an admin on the login; the server refuses every change from such a login.
migrate((app) => {
  const users = app.findCollectionByNameOrId("users");
  if (!users.fields.getByName("readOnly")) users.fields.add(new BoolField({ name: "readOnly" }));
  app.save(users);
}, (app) => {
  const users = app.findCollectionByNameOrId("users");
  const f = users.fields.getByName("readOnly"); if (f) users.fields.removeById(f.id);
  app.save(users);
});
