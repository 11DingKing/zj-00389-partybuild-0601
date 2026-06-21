import { Router, Request, Response } from "express";
import db from "../db";

const router = Router();

// 签到
router.post("/", (req: Request, res: Response) => {
  const { activityId, userId, serviceHours } = req.body;
  const activityIdNum = Number(activityId);
  const userIdNum = Number(userId);

  const checkinTransaction = db.transaction(() => {
    const registration = db
      .prepare(
        `
      SELECT * FROM registrations WHERE activityId = ? AND userId = ? AND status = 'registered'
    `,
      )
      .get(activityIdNum, userIdNum);

    if (!registration) {
      return {
        error: { status: 400, message: "未报名此活动或不在正式名单中" },
      };
    }

    const activity = db
      .prepare("SELECT * FROM activities WHERE id = ?")
      .get(activityIdNum);
    let hours = serviceHours;
    if (
      !hours &&
      activity &&
      (activity as any).category === "volunteer_service"
    ) {
      hours = (activity as any).serviceHours || 2;
    }

    db.prepare(
      `
      INSERT OR IGNORE INTO checkin_records (activityId, userId, status)
      VALUES (?, ?, 'pending')
    `,
    ).run(activityIdNum, userIdNum);

    const stmt = db.prepare(`
      UPDATE checkin_records 
      SET status = 'checked_in', checkinTime = CURRENT_TIMESTAMP, serviceHours = ?
      WHERE activityId = ? AND userId = ?
    `);

    stmt.run(hours || 0, activityIdNum, userIdNum);

    return { success: { serviceHours: hours || 0 } };
  });

  try {
    const result = checkinTransaction();
    if (result.error) {
      res
        .status(result.error.status)
        .json({ success: false, message: result.error.message });
    } else {
      res.json({
        success: true,
        message: "签到成功",
        data: result.success,
      });
    }
  } catch (err) {
    res.status(500).json({ success: false, message: "签到失败，请稍后重试" });
  }
});

// 获取活动签到列表
router.get("/activity/:activityId", (req: Request, res: Response) => {
  const { activityId } = req.params;
  const activityIdNum = Number(activityId);

  const rawRecords = db
    .prepare(
      `
    SELECT 
      r.id as registrationId,
      r.status as registrationStatus,
      r.registeredAt,
      r.waitlistOrder,
      COALESCE(c.id, 0) as checkinRecordId,
      COALESCE(c.status, 'pending') as status,
      c.checkinTime,
      COALESCE(c.serviceHours, 0) as serviceHours,
      u.id as userId,
      u.name,
      u.phone,
      u.isPartyMember
    FROM registrations r
    JOIN users u ON r.userId = u.id
    LEFT JOIN checkin_records c ON r.activityId = c.activityId AND r.userId = c.userId
    WHERE r.activityId = ? AND r.status = 'registered'
    ORDER BY 
      CASE COALESCE(c.status, 'pending') 
        WHEN 'checked_in' THEN 1 
        WHEN 'pending' THEN 2 
        ELSE 3 
      END,
      c.checkinTime ASC,
      r.registeredAt ASC
  `,
    )
    .all(activityIdNum);

  const records = rawRecords.map((r: any) => ({
    id: r.checkinRecordId || r.registrationId,
    activityId: activityIdNum,
    userId: r.userId,
    status: r.status,
    checkinTime: r.checkinTime,
    serviceHours: r.serviceHours,
    name: r.name,
    phone: r.phone,
    isPartyMember: r.isPartyMember,
    registrationStatus: r.registrationStatus,
    registrationId: r.registrationId,
    registeredAt: r.registeredAt,
  }));

  res.json({
    success: true,
    data: records,
  });
});

// 获取用户签到记录
router.get("/user/:userId", (req: Request, res: Response) => {
  const { userId } = req.params;

  const records = db
    .prepare(
      `
    SELECT c.*, a.title, a.category, a.location, a.startTime, a.endTime
    FROM checkin_records c
    JOIN activities a ON c.activityId = a.id
    WHERE c.userId = ? AND c.status = 'checked_in'
    ORDER BY c.checkinTime DESC
  `,
    )
    .all(Number(userId));

  res.json({
    success: true,
    data: records,
  });
});

// 标记缺席
router.post("/absent", (req: Request, res: Response) => {
  const { activityId, userId } = req.body;
  const activityIdNum = Number(activityId);
  const userIdNum = Number(userId);

  const absentTransaction = db.transaction(() => {
    const registration = db
      .prepare(
        `
      SELECT * FROM registrations WHERE activityId = ? AND userId = ? AND status = 'registered'
    `,
      )
      .get(activityIdNum, userIdNum);

    if (!registration) {
      return {
        error: { status: 400, message: "未报名此活动或不在正式名单中" },
      };
    }

    db.prepare(
      `
      INSERT OR IGNORE INTO checkin_records (activityId, userId, status)
      VALUES (?, ?, 'pending')
    `,
    ).run(activityIdNum, userIdNum);

    const stmt = db.prepare(`
      UPDATE checkin_records 
      SET status = 'absent', serviceHours = 0
      WHERE activityId = ? AND userId = ?
    `);

    stmt.run(activityIdNum, userIdNum);

    return { success: true };
  });

  try {
    const result = absentTransaction();
    if (result.error) {
      res
        .status(result.error.status)
        .json({ success: false, message: result.error.message });
    } else {
      res.json({ success: true, message: "已标记为缺席" });
    }
  } catch (err) {
    res.status(500).json({ success: false, message: "操作失败，请稍后重试" });
  }
});

export default router;
