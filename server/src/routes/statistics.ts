import { Router, Request, Response } from "express";
import db from "../db";

const router = Router();

// 获取统计数据
router.get("/", (_req: Request, res: Response) => {
  // 总活动数
  const totalActivities = (
    db.prepare("SELECT COUNT(*) as count FROM activities").get() as any
  ).count;

  // 总报名人次
  const totalRegistrations = (
    db
      .prepare(
        `
    SELECT COUNT(*) as count FROM registrations WHERE status = 'registered'
  `,
      )
      .get() as any
  ).count;

  // 志愿服务总时长
  const totalVolunteerHours = (
    db
      .prepare(
        `
    SELECT COALESCE(SUM(c.serviceHours), 0) as total
    FROM checkin_records c
    JOIN activities a ON c.activityId = a.id
    WHERE a.category = 'volunteer_service' AND c.status = 'checked_in'
  `,
      )
      .get() as any
  ).total;

  // 总用户数
  const totalUsers = (
    db.prepare("SELECT COUNT(*) as count FROM users").get() as any
  ).count;

  // 人均参与度（总签到数 / 总用户数）
  const totalCheckins = (
    db
      .prepare(
        `
    SELECT COUNT(*) as count FROM checkin_records WHERE status = 'checked_in'
  `,
      )
      .get() as any
  ).count;

  const avgParticipation =
    totalUsers > 0 ? Number((totalCheckins / totalUsers).toFixed(2)) : 0;

  // 按分类统计
  const byCategory = db
    .prepare(
      `
    SELECT 
      a.category,
      COUNT(DISTINCT a.id) as count,
      COUNT(DISTINCT CASE WHEN r.status = 'registered' THEN r.id END) as registrations
    FROM activities a
    LEFT JOIN registrations r ON a.id = r.activityId
    GROUP BY a.category
    ORDER BY a.category
  `,
    )
    .all() as any[];

  // 月度活动趋势
  const monthlyTrend = db
    .prepare(
      `
    SELECT 
      strftime('%Y-%m', startTime) as month,
      COUNT(*) as count,
      (SELECT COUNT(*) FROM registrations r WHERE r.activityId = a.id AND r.status = 'registered') as registrations,
      COALESCE((SELECT SUM(c.serviceHours) FROM checkin_records c WHERE c.activityId = a.id AND c.status = 'checked_in'), 0) as hours
    FROM activities a
    GROUP BY strftime('%Y-%m', startTime)
    ORDER BY month DESC
    LIMIT 6
  `,
    )
    .all();

  // 品牌活动成效 - 按分类汇总详细数据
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
      (SELECT COALESCE(AVG(f.rating), 0) FROM activity_feedback f WHERE f.activityId IN (SELECT id FROM activities WHERE category = a.category)) as avgRating
    FROM activities a
    LEFT JOIN registrations r ON a.id = r.activityId
    LEFT JOIN checkin_records c ON a.id = c.activityId AND r.userId = c.userId
    GROUP BY a.category
    ORDER BY activityCount DESC
  `,
    )
    .all();

  // 活动评价排行
  const topRatedActivities = db
    .prepare(
      `
    SELECT 
      a.id, a.title, a.category, a.startTime,
      COALESCE(AVG(f.rating), 0) as avgRating,
      COUNT(f.id) as feedbackCount,
      (SELECT COUNT(*) FROM registrations WHERE activityId = a.id AND status = 'registered') as registrationCount
    FROM activities a
    LEFT JOIN activity_feedback f ON a.id = f.activityId
    WHERE a.status = 'completed'
    GROUP BY a.id
    HAVING feedbackCount > 0
    ORDER BY avgRating DESC, feedbackCount DESC
    LIMIT 10
  `,
    )
    .all();

  // 志愿服务排行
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
    GROUP BY u.id
    HAVING totalHours > 0
    ORDER BY totalHours DESC, activityCount DESC
    LIMIT 10
  `,
    )
    .all();

  // 证明审核统计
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

  // 近期活动
  const recentActivities = db
    .prepare(
      `
    SELECT * FROM activities ORDER BY startTime DESC LIMIT 5
  `,
    )
    .all();

  res.json({
    success: true,
    data: {
      totalActivities,
      totalRegistrations,
      totalVolunteerHours,
      totalUsers,
      totalCheckins,
      avgParticipation,
      byCategory,
      monthlyTrend,
      brandEffectiveness,
      topRatedActivities,
      topVolunteers,
      certificateStats,
      recentActivities,
    },
  });
});

// 获取用户个人统计
router.get("/user/:userId", (req: Request, res: Response) => {
  const { userId } = req.params;

  // 总参与活动数
  const totalActivities = (
    db
      .prepare(
        `
    SELECT COUNT(*) as count FROM registrations 
    WHERE userId = ? AND status = 'registered'
  `,
      )
      .get(Number(userId)) as any
  ).count;

  // 总签到次数
  const totalCheckins = (
    db
      .prepare(
        `
    SELECT COUNT(*) as count FROM checkin_records 
    WHERE userId = ? AND status = 'checked_in'
  `,
      )
      .get(Number(userId)) as any
  ).count;

  // 志愿服务总时长
  const totalVolunteerHours = (
    db
      .prepare(
        `
    SELECT COALESCE(SUM(serviceHours), 0) as total
    FROM checkin_records
    WHERE userId = ? AND status = 'checked_in'
  `,
      )
      .get(Number(userId)) as any
  ).total;

  // 按分类统计
  const byCategory = db
    .prepare(
      `
    SELECT 
      a.category,
      COUNT(*) as count
    FROM registrations r
    JOIN activities a ON r.activityId = a.id
    WHERE r.userId = ? AND r.status = 'registered'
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
