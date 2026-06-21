import { Router, Request, Response } from "express";
import db from "../db";

const router = Router();

router.get("/", (_req: Request, res: Response) => {
  const totalActivities = (
    db
      .prepare(
        "SELECT COUNT(*) as count FROM activities WHERE auditStatus = 'approved'",
      )
      .get() as any
  ).count;

  const totalRegistrations = (
    db
      .prepare(
        `
    SELECT COUNT(*) as count FROM registrations r
    JOIN activities a ON r.activityId = a.id
    WHERE r.status = 'registered' AND a.auditStatus = 'approved'
  `,
      )
      .get() as any
  ).count;

  const totalVolunteerHours = (
    db
      .prepare(
        `
    SELECT COALESCE(SUM(c.serviceHours), 0) as total
    FROM checkin_records c
    JOIN activities a ON c.activityId = a.id
    WHERE a.category = 'volunteer_service' AND c.status = 'checked_in'
    AND a.auditStatus = 'approved'
  `,
      )
      .get() as any
  ).total;

  const totalUsers = (
    db.prepare("SELECT COUNT(*) as count FROM users").get() as any
  ).count;

  const totalCheckins = (
    db
      .prepare(
        `
    SELECT COUNT(*) as count FROM checkin_records c
    JOIN activities a ON c.activityId = a.id
    WHERE c.status = 'checked_in' AND a.auditStatus = 'approved'
  `,
      )
      .get() as any
  ).count;

  const avgParticipation =
    totalUsers > 0 ? Number((totalCheckins / totalUsers).toFixed(2)) : 0;

  const byCategory = db
    .prepare(
      `
    SELECT 
      a.category,
      COUNT(DISTINCT a.id) as count,
      COUNT(DISTINCT CASE WHEN r.status = 'registered' THEN r.id END) as registrations
    FROM activities a
    LEFT JOIN registrations r ON a.id = r.activityId
    WHERE a.auditStatus = 'approved'
    GROUP BY a.category
    ORDER BY a.category
  `,
    )
    .all() as any[];

  const auditStats = db
    .prepare(
      `
    SELECT auditStatus, COUNT(*) as count
    FROM activities
    GROUP BY auditStatus
  `,
    )
    .all() as any[];

  const urgentCount = (
    db
      .prepare(
        "SELECT COUNT(*) as count FROM activities WHERE isUrgent = 1 AND auditStatus = 'approved'",
      )
      .get() as any
  ).count;

  const pendingAuditCount = (
    db
      .prepare(
        "SELECT COUNT(*) as count FROM activities WHERE auditStatus = 'pending'",
      )
      .get() as any
  ).count;

  const monthlyTrend = db
    .prepare(
      `
    SELECT 
      strftime('%Y-%m', startTime) as month,
      COUNT(*) as count,
      (SELECT COUNT(*) FROM registrations r WHERE r.activityId = a.id AND r.status = 'registered') as registrations,
      COALESCE((SELECT SUM(c.serviceHours) FROM checkin_records c WHERE c.activityId = a.id AND c.status = 'checked_in'), 0) as hours
    FROM activities a
    WHERE a.auditStatus = 'approved'
    GROUP BY strftime('%Y-%m', startTime)
    ORDER BY month DESC
    LIMIT 6
  `,
    )
    .all();

  const brandEffectiveness = db
    .prepare(
      `
    SELECT 
      a.category,
      COUNT(DISTINCT a.id) as activityCount,
      COUNT(DISTINCT CASE WHEN r.status = 'registered' THEN r.id END) as registrationCount,
      COUNT(DISTINCT CASE WHEN c.status = 'checked_in' THEN c.id END) as checkinCount,
      COALESCE(SUM(CASE WHEN c.status = 'checked_in' THEN c.serviceHours ELSE 0 END), 0) as totalHours,
      COUNT(DISTINCT CASE WHEN r.status = 'registered' THEN r.userId END) as participantCount,
      (SELECT COALESCE(AVG(f.rating), 0) FROM activity_feedback f WHERE f.activityId IN (SELECT id FROM activities WHERE category = a.category AND auditStatus = 'approved')) as avgRating
    FROM activities a
    LEFT JOIN registrations r ON a.id = r.activityId
    LEFT JOIN checkin_records c ON a.id = c.activityId AND r.userId = c.userId
    WHERE a.auditStatus = 'approved'
    GROUP BY a.category
    ORDER BY activityCount DESC
  `,
    )
    .all();

  const activitySourceStats = db
    .prepare(
      `
    SELECT
      CASE 
        WHEN isUrgent = 1 THEN 'urgent'
        ELSE 'normal'
      END as sourceType,
      COUNT(*) as count,
      COUNT(DISTINCT CASE WHEN r.status = 'registered' THEN r.id END) as registrations
    FROM activities a
    LEFT JOIN registrations r ON a.id = r.activityId
    WHERE a.auditStatus = 'approved'
    GROUP BY sourceType
    ORDER BY count DESC
  `,
    )
    .all();

  const topRatedActivities = db
    .prepare(
      `
    SELECT 
      a.id, a.title, a.category, a.startTime, a.isUrgent,
      COALESCE(AVG(f.rating), 0) as avgRating,
      COUNT(f.id) as feedbackCount,
      (SELECT COUNT(*) FROM registrations WHERE activityId = a.id AND status = 'registered') as registrationCount
    FROM activities a
    LEFT JOIN activity_feedback f ON a.id = f.activityId
    WHERE a.status = 'completed' AND a.auditStatus = 'approved'
    GROUP BY a.id
    HAVING feedbackCount > 0
    ORDER BY avgRating DESC, feedbackCount DESC
    LIMIT 10
  `,
    )
    .all();

  const topVolunteers = db
    .prepare(
      `
    SELECT 
      u.id, u.name, u.phone, u.isPartyMember,
      COUNT(DISTINCT c.activityId) as activityCount,
      COALESCE(SUM(c.serviceHours), 0) as totalHours,
      COUNT(DISTINCT CASE WHEN cert.status = 'approved' THEN cert.id END) as certificateCount
    FROM users u
    LEFT JOIN checkin_records c ON u.id = c.userId AND c.status = 'checked_in'
    LEFT JOIN volunteer_certificates cert ON u.id = cert.userId
    LEFT JOIN activities a ON c.activityId = a.id
    WHERE (a.auditStatus = 'approved' OR a.auditStatus IS NULL)
    GROUP BY u.id
    HAVING totalHours > 0
    ORDER BY totalHours DESC, activityCount DESC
    LIMIT 10
  `,
    )
    .all();

  const certificateStats = db
    .prepare(
      `
    SELECT 
      status,
      COUNT(*) as count,
      COALESCE(SUM(serviceHours), 0) as totalHours
    FROM volunteer_certificates
    GROUP BY status
  `,
    )
    .all();

  const recentActivities = db
    .prepare(
      `
    SELECT * FROM activities 
    ORDER BY isUrgent DESC, updatedAt DESC 
    LIMIT 10
  `,
    )
    .all();

  const avgRating = (
    db
      .prepare(
        `
    SELECT COALESCE(AVG(rating), 0) as avg FROM activity_feedback f
    JOIN activities a ON f.activityId = a.id
    WHERE a.auditStatus = 'approved'
  `,
      )
      .get() as any
  ).avg;

  const feedbackCount = (
    db
      .prepare(
        `
    SELECT COUNT(*) as count FROM activity_feedback f
    JOIN activities a ON f.activityId = a.id
    WHERE a.auditStatus = 'approved'
  `,
      )
      .get() as any
  ).count;

  const certTotal = (
    db
      .prepare("SELECT COUNT(*) as count FROM volunteer_certificates")
      .get() as any
  ).count;

  const certPending = (
    db
      .prepare(
        "SELECT COUNT(*) as count FROM volunteer_certificates WHERE status = 'pending'",
      )
      .get() as any
  ).count;

  const certApproved = (
    db
      .prepare(
        "SELECT COUNT(*) as count FROM volunteer_certificates WHERE status = 'approved'",
      )
      .get() as any
  ).count;

  const certRejected = (
    db
      .prepare(
        "SELECT COUNT(*) as count FROM volunteer_certificates WHERE status = 'rejected'",
      )
      .get() as any
  ).count;

  const certTotalHours = (
    db
      .prepare(
        "SELECT COALESCE(SUM(serviceHours), 0) as total FROM volunteer_certificates WHERE status = 'approved'",
      )
      .get() as any
  ).total;

  const certStatsMap: any = {
    total: certTotal,
    pending: certPending,
    approved: certApproved,
    rejected: certRejected,
    totalHours: certTotalHours,
  };
  certificateStats.forEach((s: any) => {
    certStatsMap[s.status] = s.count;
    if (s.status === "approved") {
      certStatsMap.totalHours = s.totalHours;
    }
  });

  res.json({
    success: true,
    data: {
      totalActivities,
      totalRegistrations,
      totalVolunteerHours,
      totalUsers,
      totalCheckins,
      avgParticipation,
      avgRating,
      feedbackCount,
      byCategory,
      auditStats,
      urgentCount,
      pendingAuditCount,
      activitySourceStats,
      monthlyTrend,
      brandEffectiveness,
      topRatedActivities,
      topVolunteers,
      certificateStats: certStatsMap,
      recentActivities,
    },
  });
});

router.get("/user/:userId", (req: Request, res: Response) => {
  const { userId } = req.params;

  const totalActivities = (
    db
      .prepare(
        `
    SELECT COUNT(*) as count FROM registrations r
    JOIN activities a ON r.activityId = a.id
    WHERE r.userId = ? AND r.status = 'registered' AND a.auditStatus = 'approved'
  `,
      )
      .get(Number(userId)) as any
  ).count;

  const totalCheckins = (
    db
      .prepare(
        `
    SELECT COUNT(*) as count FROM checkin_records c
    JOIN activities a ON c.activityId = a.id
    WHERE c.userId = ? AND c.status = 'checked_in' AND a.auditStatus = 'approved'
  `,
      )
      .get(Number(userId)) as any
  ).count;

  const totalVolunteerHours = (
    db
      .prepare(
        `
    SELECT COALESCE(SUM(c.serviceHours), 0) as total
    FROM checkin_records c
    JOIN activities a ON c.activityId = a.id
    WHERE c.userId = ? AND c.status = 'checked_in' AND a.auditStatus = 'approved'
  `,
      )
      .get(Number(userId)) as any
  ).total;

  const byCategory = db
    .prepare(
      `
    SELECT 
      a.category,
      COUNT(*) as count,
      COALESCE(SUM(CASE WHEN c.status = 'checked_in' THEN c.serviceHours ELSE 0 END), 0) as hours
    FROM registrations r
    JOIN activities a ON r.activityId = a.id
    LEFT JOIN checkin_records c ON r.activityId = c.activityId AND r.userId = c.userId
    WHERE r.userId = ? AND r.status = 'registered' AND a.auditStatus = 'approved'
    GROUP BY a.category
  `,
    )
    .all(Number(userId));

  res.json({
    success: true,
    data: {
      totalActivities,
      totalCheckins,
      totalVolunteerHours,
      byCategory,
    },
  });
});

export default router;
