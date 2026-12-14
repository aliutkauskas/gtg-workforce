/// <reference path="../pb_data/types.d.ts" />
// Every way of setting a password (reset email, welcome email, admin) needs at least 10 characters. Passwords stay bcrypt-hashed by PocketBase.
migrate((app) => {
  const users = app.findCollectionByNameOrId("users");
  const f = users.fields.getByName("password");
  if (f && (f.min || 0) < 10) { f.min = 10; app.save(users) }
}, (app) => {
  const users = app.findCollectionByNameOrId("users");
  const f = users.fields.getByName("password");
  if (f) { f.min = 8; app.save(users) }
});
