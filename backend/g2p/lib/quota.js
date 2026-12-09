'use strict';

const FREE_MONTHLY_LIMIT = 250;

/**
 * Resolves a vendor's effective plan ('PRO' or 'FREE') accounting for subscription expiry.
 */
function getEffectivePlan(vendorRow) {
  if (!vendorRow) return 'FREE';
  const isExpired =
    vendorRow.subscription_ends_at &&
    new Date(vendorRow.subscription_ends_at) < new Date();
  return vendorRow.plan_type === 'PRO' && !isExpired ? 'PRO' : 'FREE';
}

/**
 * Counts files received by a vendor in the current calendar month across:
 *   - regular G2P uploads (`files` joined with `requests`)
 *   - Print Shop jobs (`printshop_jobs`)
 *   - `g2p_analytics_events` (`upload_received`) as a floor so deleted files
 *     cannot reset a Free user's monthly quota.
 *
 * Uses GREATEST(analytics, files + printshop_jobs) so existing printshop_jobs
 * created prior to analytics logging are counted without double-counting new ones.
 */
async function getMonthlyFilesReceived(db, vendorId) {
  const res = await db.query(
    `SELECT GREATEST(
       COALESCE((SELECT COUNT(*)::int FROM g2p_analytics_events WHERE vendor_id = $1::text AND event_type = 'upload_received' AND created_at >= date_trunc('month', NOW())), 0),
       COALESCE((SELECT COUNT(f.id)::int FROM files f JOIN requests r ON r.id = f.request_id WHERE r.vendor_id = $1::uuid AND f.created_at >= date_trunc('month', NOW())), 0) +
       COALESCE((SELECT COUNT(pj.id)::int FROM printshop_jobs pj WHERE pj.vendor_id = $1::uuid AND pj.created_at >= date_trunc('month', NOW())), 0)
     ) AS count`,
    [vendorId]
  );
  return parseInt(res.rows[0]?.count || 0, 10);
}

/**
 * Best-effort insert of an `upload_received` analytics event.
 * Never throws so analytics failure cannot block file/job submission.
 */
async function recordUploadAnalytics(
  db,
  { vendorId, senderName, fileSizeBytes, fileType, userAgent, fileName }
) {
  try {
    await db.query(
      `INSERT INTO g2p_analytics_events
         (vendor_id, sender_name, event_type, file_size_bytes, file_type, user_agent, file_name)
       VALUES ($1, $2, 'upload_received', $3, $4, $5, $6)`,
      [
        String(vendorId),
        senderName || 'Anonymous',
        Number(fileSizeBytes) || 0,
        fileType || 'application/octet-stream',
        userAgent || 'Unknown',
        fileName || 'unknown',
      ]
    );
  } catch (err) {
    console.error('[G2P] Analytics insert error:', err.message);
  }
}

module.exports = {
  FREE_MONTHLY_LIMIT,
  getEffectivePlan,
  getMonthlyFilesReceived,
  recordUploadAnalytics,
};
