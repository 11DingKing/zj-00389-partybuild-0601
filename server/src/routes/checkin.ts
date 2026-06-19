import { Router, Request, Response } from "express";
import db from "../db";

const router = Router();

// 签到
router.post("/", (req: Request, res: Response) => {
  const { activityId, userId, serviceHours } = req.body;

  // 检查是否已报名
  const registration = db
    .prepare(
      `
    SELECT * FROM registrations WHERE activityId = ? AND userId = ? AND status = 'registered'
  `,
    )
    .get(Number(activityId), Number(userId));

  if (!registration) {
    res
      .status(400)
      .json({ success: false, message: "未报名此活动或不在正式名单中" });
    return;
  }

  // 检查活动是否是志愿服务类型
  const activity = db
    .prepare("SELECT * FROM activities WHERE id = ?")
    .get(Number(activityId));
  let hours = serviceHours;
  if (
    !hours &&
    activity &&
    (activity as any).category === "volunteer_service"
  ) {
    hours = (activity as any).serviceHours || 2;
  }

  const stmt = db.prepare(`
    UPDATE checkin_records 
    SET status = 'checked_in', checkinTime = CURRENT_TIMESTAMP, serviceHours = ?
    WHERE activityId = ? AND userId = ?
  `);

  const result = stmt.run(hours || 0, Number(activityId), Number(userId));

  if (result.changes === 0) {
    res.status(404).json({ success: false, message: "签到记录不存在" });
    return;
  }

  res.json({
    success: true,
    message: "签到成功",
    data: { serviceHours: hours || 0 },
  });
});

// 获取活动签到列表
router.get("/activity/:activityId", (req: Request, res: Response) => {
  const { activityId } = req.params;

  const records = db
    .prepare(
      `
    SELECT c.*, u.name, u.phone, u.isPartyMember, r.status as registrationStatus
    FROM checkin_records c
    JOIN users u ON c.userId = u.id
    JOIN registrations r ON c.activityId = r.activityId AND c.userId = r.userId
    WHERE c.activityId = ? AND r.status = 'registered'
    ORDER BY 
      CASE c.status 
        WHEN 'checked_in' THEN 1 
        WHEN 'pending' THEN 2 
        ELSE 3 
      END,
      c.checkinTime ASC
  `,
    )
    .all(Number(activityId));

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

  const stmt = db.prepare(`
    UPDATE checkin_records 
    SET status = 'absent', serviceHours = 0
    WHERE activityId = ? AND userId = ?
  `);

  const result = stmt.run(Number(activityId), Number(userId));

  if (result.changes === 0) {
    res.status(404).json({ success: false, message: "记录不存在" });
    return;
  }

  res.json({ success: true, message: "已标记为缺席" });
});

export default router;
