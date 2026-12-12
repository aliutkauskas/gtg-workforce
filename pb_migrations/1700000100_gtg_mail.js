/// <reference path="../pb_data/types.d.ts" />
migrate((app) => {
  const users = app.findCollectionByNameOrId("users");
  users.passwordResetToken.duration = 259200; // set-password links stay valid for 3 days
  users.resetPasswordTemplate.subject = "Set a new password for {APP_NAME}";
  users.resetPasswordTemplate.body = '<div style="font-family:Arial,sans-serif;max-width:520px;margin:auto;color:#11131a"><div style="background:#0b1d33;color:#fff;padding:18px 22px;border-radius:12px 12px 0 0;font-weight:700">GTGlobal Engineering · Workforce</div><div style="border:1px solid #e5e7eb;border-top:0;border-radius:0 0 12px 12px;padding:22px"><p>Hello,</p><p>Someone asked to reset the password for your {APP_NAME} login. Choose a new password with the button below. The link works for 3 days.</p><p><a href="{APP_URL}/#reset={TOKEN}" style="display:inline-block;background:#2563eb;color:#fff;text-decoration:none;padding:12px 18px;border-radius:10px;font-weight:700">Choose a new password</a></p><p style="color:#6b7280;font-size:13px">If you didn\'t ask for this, you can ignore this email.</p></div></div>';
  app.save(users);
  const s = app.settings();
  if (!s.meta.senderAddress || /example\.com$/.test(s.meta.senderAddress)) s.meta.senderAddress = "info@gtglobaleng.com";
  s.meta.senderName = "GTG Workforce";
  if (!s.meta.appURL || /localhost|127\.0\.0\.1/.test(s.meta.appURL)) s.meta.appURL = "https://app.gtglobaleng.com";
  if (!s.smtp.host || /example\.com$/.test(s.smtp.host)) { s.smtp.host = "smtp.hostinger.com"; s.smtp.port = 465; s.smtp.tls = true; s.smtp.username = "info@gtglobaleng.com"; s.smtp.authMethod = "PLAIN" }
  app.save(s);
}, (app) => {});
