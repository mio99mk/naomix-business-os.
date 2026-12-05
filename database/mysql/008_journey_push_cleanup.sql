-- The first live transfer copied naomix.eu's push subscriptions and send logs.
-- They belong to naomix.eu's own reminders; on naomix.pro the phone subscribes again.
DELETE FROM j_kv WHERE k IN ('push_subs', 'push_q', 'mail_am', 'mail_pm', 'wk_sent', 'bk_sent') OR k LIKE 'push\_sent\_%';
