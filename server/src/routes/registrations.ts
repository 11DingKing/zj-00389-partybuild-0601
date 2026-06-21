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
  const activityIdNum = Number(activityId);
  const userIdNum = Number(userId);

  const registerTransaction = db.transaction(() => {
    const activity = db
      .prepare("SELECT * FROM activities WHERE id = ?")
      .get(activityIdNum);
    if (!activity) {
      return { error: { status: 404, message: "活动不存在" } };
    }
    if ((activity as any).auditStatus !== "approved") {
      const statusMap: Record<string, string> = {
        draft: "草稿",
        pending: "待审核",
        rejected: "已驳回",
      };
      const statusText = statusMap[(activity as any).auditStatus] || "审核中";
      return {
        error: {
          status: 400,
          message: `该活动当前处于「${statusText}」状态，暂不可报名`,
        },
      };
    }

    const user = db.prepare("SELECT * FROM users WHERE id = ?").get(userIdNum);
    if (!user) {
      return { error: { status: 404, message: "用户不存在" } };
    }

    const existing = db
      .prepare(
        `
      SELECT * FROM registrations WHERE activityId = ? AND userId = ? AND status != 'cancelled'
    `,
      )
      .get(activityIdNum, userIdNum);

    if (existing) {
      return { error: { status: 400, message: "您已报名此活动" } };
    }

    const registeredCount = (
      db
        .prepare(
          `
      SELECT COUNT(*) as count FROM registrations 
      WHERE activityId = ? AND status = 'registered'
    `,
        )
        .get(activityIdNum) as { count: number }
    ).count;

    const quota = (activity as any).quota;
    const hasQuota = registeredCount < quota;
    const status = hasQuota ? "registered" : "waitlist";
    let waitlistOrder: number | null = null;

    if (!hasQuota) {
      const waitlistCount = (
        db
          .prepare(
            `
        SELECT COUNT(*) as count FROM registrations 
        WHERE activityId = ? AND status = 'waitlist'
      `,
          )
          .get(activityIdNum) as { count: number }
      ).count;
      waitlistOrder = waitlistCount + 1;
    }

    const stmt = db.prepare(`
      INSERT INTO registrations (activityId, userId, status, waitlistOrder)
      VALUES (?, ?, ?, ?)
    `);

    stmt.run(activityIdNum, userIdNum, status, waitlistOrder);

    db.prepare(
      `
      INSERT OR IGNORE INTO checkin_records (activityId, userId, status)
      VALUES (?, ?, 'pending')
    `,
    ).run(activityIdNum, userIdNum);

    return {
      success: {
        status,
        waitlistOrder,
        message: hasQuota ? "报名成功" : `已加入候补队列，第${waitlistOrder}位`,
      },
    };
  });

  try {
    const result = registerTransaction();
    if (result.error) {
      res.status(result.error.status).json({
        success: false,
        message: result.error.message,
      });
    } else {
      res.json({
        success: true,
        data: result.success,
      });
    }
  } catch (err) {
    res.status(500).json({
      success: false,
      message: "报名失败，请稍后重试",
    });
  }
});

// 取消报名
router.post("/cancel", (req: Request, res: Response) => {
  const { activityId, userId } = req.body;
  const activityIdNum = Number(activityId);
  const userIdNum = Number(userId);

  const cancelTransaction = db.transaction(() => {
    const registration = db
      .prepare(
        `
      SELECT * FROM registrations WHERE activityId = ? AND userId = ? AND status != 'cancelled'
    `,
      )
      .get(activityIdNum, userIdNum);

    if (!registration) {
      return { error: { status: 404, message: "报名记录不存在" } };
    }

    const wasRegistered = (registration as any).status === "registered";

    db.prepare(
      `
      UPDATE registrations SET status = 'cancelled', waitlistOrder = NULL
      WHERE activityId = ? AND userId = ?
    `,
    ).run(activityIdNum, userIdNum);

    db.prepare(
      `
      DELETE FROM checkin_records WHERE activityId = ? AND userId = ?
    `,
    ).run(activityIdNum, userIdNum);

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
        .get(activityIdNum);

      if (firstWaitlist) {
        const firstWaitlistAny = firstWaitlist as any;
        db.prepare(
          `
          UPDATE registrations SET status = 'registered', waitlistOrder = NULL
          WHERE id = ?
        `,
        ).run(firstWaitlistAny.id);

        db.prepare(
          `
          INSERT OR IGNORE INTO checkin_records (activityId, userId, status)
          VALUES (?, ?, 'pending')
        `,
        ).run(activityIdNum, firstWaitlistAny.userId);

        const remainingWaitlist = db
          .prepare(
            `
          SELECT id FROM registrations 
          WHERE activityId = ? AND status = 'waitlist'
          ORDER BY waitlistOrder ASC
        `,
          )
          .all(activityIdNum);

        const updateStmt = db.prepare(
          `
          UPDATE registrations SET waitlistOrder = ?
          WHERE id = ?
        `,
        );

        remainingWaitlist.forEach((item: any, index: number) => {
          updateStmt.run(index + 1, item.id);
        });
      }
    }

    return { success: true };
  });

  try {
    const result = cancelTransaction();
    if (result.error) {
      res.status(result.error.status).json({
        success: false,
        message: result.error.message,
      });
    } else {
      res.json({ success: true, message: "取消报名成功" });
    }
  } catch (err) {
    res.status(500).json({
      success: false,
      message: "取消报名失败，请稍后重试",
    });
  }
});

export default router;
