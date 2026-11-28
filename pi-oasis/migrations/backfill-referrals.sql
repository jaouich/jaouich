-- One-time backfill (2026-11-28): players invited before the activity log existed never counted for the referral race.
-- Dry run first: the SELECT at the end of this file. NOW is the run time in ms (also marks the rows inserted by this run).
-- 1) count every invited player who really played (activity row or xp > 0), not self, not on the inviter's network
INSERT OR IGNORE INTO ref_rewards (invitee, inviter, at, paid)
SELECT u.uid, u.referrer, 1795906166995, 1 FROM users u JOIN users r ON r.uid = u.referrer LEFT JOIN state s ON s.uid = u.uid
WHERE u.uid != u.referrer AND NOT (u.net IS NOT NULL AND u.net = r.net)
  AND (EXISTS (SELECT 1 FROM activity a WHERE a.uid = u.uid) OR COALESCE(CAST(json_extract(s.json, '$.xp') AS INTEGER), 0) > 0)
  AND NOT EXISTS (SELECT 1 FROM ref_rewards x WHERE x.invitee = u.uid);
-- 2) the invite reward, once per backfilled invitee: 3,000 dates and 5 JRY for the inviter
UPDATE state SET ver = ver + 1, json = json_set(json, '$.dates', json_extract(json, '$.dates') + 3000 * (SELECT COUNT(*) FROM ref_rewards x WHERE x.inviter = state.uid AND x.at = 1795906166995))
WHERE uid IN (SELECT inviter FROM ref_rewards WHERE at = 1795906166995);
UPDATE users SET jry_pts = COALESCE(jry_pts, 0) + 5 * (SELECT COUNT(*) FROM ref_rewards x WHERE x.inviter = users.uid AND x.at = 1795906166995)
WHERE uid IN (SELECT inviter FROM ref_rewards WHERE at = 1795906166995);
-- check
SELECT r.username, COUNT(*) AS counted FROM ref_rewards x JOIN users r ON r.uid = x.inviter WHERE x.paid = 1 GROUP BY x.inviter ORDER BY counted DESC;
