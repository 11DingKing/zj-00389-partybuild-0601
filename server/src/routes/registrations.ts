import { Router, Request, Response } from "express";
import db from "../db";

const router = Router();

// 获取活动报名列表
router.get("/activity/:activityId", (req: Request, res: Response) => {
  const { activityId } = req.params;
  const { status } = req.query;

  let whereClause = "r.activityId = ?";
  let params: any[] = [Number(activityId)];

  if (status && status !== "all") {
    whereClause += " AND r.status = ?";
    params.push(status);
  }

  const registrations = db
    .prepare(
      `
    SELECT r.*, u.name, u.phone, u.isPartyMember,
           c.status as checkinStatus, c.checkinTime, c.serviceHours
    FROM registrations r
    JOIN users u ON r.userId = u.id
    LEFT JOIN checkin_records c ON r.activityId = c.activityId AND r.userId = c.userId
    WHERE ${whereClause}
    ORDER BY 
      CASE r.status 
        WHEN 'registered' THEN 1 
        WHEN 'waitlist' THEN 2 
        ELSE 3 
      END,
      r.registeredAt ASC
  `,
    )
    .all(...params);

  res.json({
    success: true,
    data: registrations,
  });
});

// 获取用户报名列表
router.get("/user/:userId", (req: Request, res: Response) => {
  const { userId } = req.params;
  const { status } = req.query;

  let whereClause = "r.userId = ?";
  let params: any[] = [Number(userId)];

  if (status && status !== "all") {
    whereClause += " AND r.status = ?";
    params.push(status);
  }

  const registrations = db
    .prepare(
      `
    SELECT r.*, a.title, a.category, a.location, a.startTime, a.endTime,
           a.quota, a.serviceHours as activityServiceHours,
           c.status as checkinStatus, c.checkinTime, c.serviceHours
    FROM registrations r
    JOIN activities a ON r.activityId = a.id
    LEFT JOIN checkin_records c ON r.activityId = c.activityId AND r.userId = c.userId
    WHERE ${whereClause}
    ORDER BY a.startTime DESC
  `,
    )
    .all(...params);

  // 为每个活动计算当前报名人数
  const result = registrations.map((reg: any) => {
    const registered = db
      .prepare(
        `
      SELECT COUNT(*) as count FROM registrations 
      WHERE activityId = ? AND status = 'registered'
    `,
      )
      .get(reg.activityId) as { count: number };

    return {
      ...reg,
      currentRegistered: registered.count,
    };
  });

  res.json({
    success: true,
    data: result,
  });
});

// 报名活动
router.post("/", (req: Request, res: Response) => {
  const { activityId, userId } = req.body;

  // 检查活动是否存在
  const activity = db
    .prepare("SELECT * FROM activities WHERE id = ?")
    .get(Number(activityId));
  if (!activity) {
    res.status(404).json({ success: false, message: "活动不存在" });
    return;
  }

  // 检查用户是否存在
  const user = db
    .prepare("SELECT * FROM users WHERE id = ?")
    .get(Number(userId));
  if (!user) {
    res.status(404).json({ success: false, message: "用户不存在" });
    return;
  }

  // 检查是否已报名
  const existing = db
    .prepare(
      `
    SELECT * FROM registrations WHERE activityId = ? AND userId = ? AND status != 'cancelled'
  `,
    )
    .get(Number(activityId), Number(userId));

  if (existing) {
    res.status(400).json({ success: false, message: "您已报名此活动" });
    return;
  }

  // 检查名额
  const registeredCount = db
    .prepare(
      `
    SELECT COUNT(*) as count FROM registrations 
    WHERE activityId = ? AND status = 'registered'
  `,
    )
    .get(Number(activityId)) as { count: number };

  const hasQuota = registeredCount.count < (activity as any).quota;
  const status = hasQuota ? "registered" : "waitlist";
  let waitlistOrder: number | null = null;

  if (!hasQuota) {
    const waitlistCount = db
      .prepare(
        `
      SELECT COUNT(*) as count FROM registrations 
      WHERE activityId = ? AND status = 'waitlist'
    `,
      )
      .get(Number(activityId)) as { count: number };
    waitlistOrder = waitlistCount.count + 1;
  }

  const stmt = db.prepare(`
    INSERT INTO registrations (activityId, userId, status, waitlistOrder)
    VALUES (?, ?, ?, ?)
  `);

  stmt.run(Number(activityId), Number(userId), status, waitlistOrder);

  // 自动创建签到记录
  db.prepare(
    `
    INSERT OR IGNORE INTO checkin_records (activityId, userId, status)
    VALUES (?, ?, 'pending')
  `,
  ).run(Number(activityId), Number(userId));

  res.json({
    success: true,
    data: {
      status,
      waitlistOrder,
      message: hasQuota ? "报名成功" : `已加入候补队列，第${waitlistOrder}位`,
    },
  });
});

// 取消报名
router.post("/cancel", (req: Request, res: Response) => {
  const { activityId, userId } = req.body;

  const registration = db
    .prepare(
      `
    SELECT * FROM registrations WHERE activityId = ? AND userId = ? AND status != 'cancelled'
  `,
    )
    .get(Number(activityId), Number(userId));

  if (!registration) {
    res.status(404).json({ success: false, message: "报名记录不存在" });
    return;
  }

  const wasRegistered = (registration as any).status === "registered";

  // 取消报名
  db.prepare(
    `
    UPDATE registrations SET status = 'cancelled', waitlistOrder = NULL
    WHERE activityId = ? AND userId = ?
  `,
  ).run(Number(activityId), Number(userId));

  // 删除签到记录
  db.prepare(
    `
    DELETE FROM checkin_records WHERE activityId = ? AND userId = ?
  `,
  ).run(Number(activityId), Number(userId));

  // 如果是正式报名取消，候补第一位转正
  if (wasRegistered) {
    const firstWaitlist = db
      .prepare(
        `
      SELECT * FROM registrations 
      WHERE activityId = ? AND status = 'waitlist'
      ORDER BY waitlistOrder ASC
      LIMIT 1
    `,
      )
      .get(Number(activityId));

    if (firstWaitlist) {
      db.prepare(
        `
        UPDATE registrations SET status = 'registered', waitlistOrder = NULL
        WHERE id = ?
      `,
      ).run((firstWaitlist as any).id);

      // 重新排序候补
      const remainingWaitlist = db
        .prepare(
          `
        SELECT * FROM registrations 
        WHERE activityId = ? AND status = 'waitlist'
        ORDER BY waitlistOrder ASC
      `,
        )
        .all(Number(activityId));

      remainingWaitlist.forEach((item: any, index: number) => {
        db.prepare(
          `
          UPDATE registrations SET waitlistOrder = ?
          WHERE id = ?
        `,
        ).run(index + 1, item.id);
      });
    }
  }

  res.json({ success: true, message: "取消报名成功" });
});

export default router;
