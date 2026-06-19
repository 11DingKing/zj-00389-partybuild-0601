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
      COUNT(*) as count
    FROM activities
    GROUP BY strftime('%Y-%m', startTime)
    ORDER BY month DESC
    LIMIT 6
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
