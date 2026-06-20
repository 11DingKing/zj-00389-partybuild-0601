import { Router, Request, Response } from "express";
import db from "../db";

const router = Router();

router.get("/:userId", (req: Request, res: Response) => {
  const { userId } = req.params;

  const user = db
    .prepare("SELECT * FROM users WHERE id = ?")
    .get(Number(userId));

  if (!user) {
    res.status(404).json({ success: false, message: "用户不存在" });
    return;
  }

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

  const totalCertificates = (
    db
      .prepare(
        `
    SELECT COUNT(*) as count FROM volunteer_certificates 
    WHERE userId = ? AND status = 'approved'
  `,
      )
      .get(Number(userId)) as any
  ).count;

  const byCategory = db
    .prepare(
      `
    SELECT 
      a.category,
      COUNT(DISTINCT r.id) as count,
      COALESCE(SUM(CASE WHEN c.status = 'checked_in' THEN c.serviceHours ELSE 0 END), 0) as hours
    FROM registrations r
    JOIN activities a ON r.activityId = a.id
    LEFT JOIN checkin_records c ON r.activityId = c.activityId AND r.userId = c.userId
    WHERE r.userId = ? AND r.status = 'registered'
    GROUP BY a.category
  `,
    )
    .all(Number(userId));

  const monthlyParticipation = db
    .prepare(
      `
    SELECT 
      strftime('%Y-%m', a.startTime) as month,
      COUNT(DISTINCT r.id) as count,
      COALESCE(SUM(CASE WHEN c.status = 'checked_in' THEN c.serviceHours ELSE 0 END), 0) as hours
    FROM registrations r
    JOIN activities a ON r.activityId = a.id
    LEFT JOIN checkin_records c ON r.activityId = c.activityId AND r.userId = c.userId
    WHERE r.userId = ? AND r.status = 'registered'
    GROUP BY strftime('%Y-%m', a.startTime)
    ORDER BY month DESC
    LIMIT 12
  `,
    )
    .all(Number(userId));

  res.json({
    success: true,
    data: {
      user,
      totalActivities,
      totalCheckins,
      totalVolunteerHours,
      totalCertificates,
      byCategory,
      monthlyParticipation: monthlyParticipation.reverse(),
    },
  });
});

router.get("/:userId/footprints", (req: Request, res: Response) => {
  const { userId } = req.params;
  const { type = "all" } = req.query;

  let whereClause = "r.userId = ?";
  let params: any[] = [Number(userId)];

  if (type === "registered") {
    whereClause += " AND r.status = 'registered'";
  } else if (type === "waitlist") {
    whereClause += " AND r.status = 'waitlist'";
  } else if (type === "cancelled") {
    whereClause += " AND r.status = 'cancelled'";
  } else if (type === "checked_in") {
    whereClause += " AND c.status = 'checked_in'";
  }

  const footprints = db
    .prepare(
      `
    SELECT 
      r.id as registrationId, r.status as registrationStatus, r.registeredAt, r.waitlistOrder,
      a.id as activityId, a.title, a.category, a.description, a.location, 
      a.startTime, a.endTime, a.quota, a.serviceHours as activityServiceHours, a.status as activityStatus,
      c.status as checkinStatus, c.checkinTime, c.serviceHours,
      f.id as feedbackId, f.rating, f.content as feedbackContent, f.createdAt as feedbackAt,
      cert.id as certificateId, cert.certificateNo, cert.status as certificateStatus, cert.serviceHours as certificateHours
    FROM registrations r
    JOIN activities a ON r.activityId = a.id
    LEFT JOIN checkin_records c ON r.activityId = c.activityId AND r.userId = c.userId
    LEFT JOIN activity_feedback f ON r.activityId = f.activityId AND r.userId = f.userId
    LEFT JOIN volunteer_certificates cert ON r.activityId = cert.activityId AND r.userId = cert.userId
    WHERE ${whereClause}
    ORDER BY a.startTime DESC
  `,
    )
    .all(...params);

  const result = footprints.map((fp: any) => {
    const registered = db
      .prepare(
        `
      SELECT COUNT(*) as count FROM registrations 
      WHERE activityId = ? AND status = 'registered'
    `,
      )
      .get(fp.activityId) as { count: number };

    return {
      ...fp,
      currentRegistered: registered.count,
    };
  });

  res.json({
    success: true,
    data: result,
  });
});

export default router;
