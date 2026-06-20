import { Router, Request, Response } from "express";
import db from "../db";

const router = Router();

router.get("/activity/:activityId", (req: Request, res: Response) => {
  const { activityId } = req.params;

  const feedbacks = db
    .prepare(
      `
    SELECT f.*, u.name, u.phone, u.isPartyMember
    FROM activity_feedback f
    JOIN users u ON f.userId = u.id
    WHERE f.activityId = ?
    ORDER BY f.createdAt DESC
  `,
    )
    .all(Number(activityId));

  const avgRating = db
    .prepare(
      `
    SELECT COALESCE(AVG(rating), 0) as avg, COUNT(*) as count
    FROM activity_feedback WHERE activityId = ?
  `,
    )
    .get(Number(activityId));

  res.json({
    success: true,
    data: {
      list: feedbacks,
      avgRating: Number((avgRating as any).avg.toFixed(1)),
      totalCount: (avgRating as any).count,
    },
  });
});

router.get("/user/:userId", (req: Request, res: Response) => {
  const { userId } = req.params;

  const feedbacks = db
    .prepare(
      `
    SELECT f.*, a.title, a.category, a.location, a.startTime, a.endTime
    FROM activity_feedback f
    JOIN activities a ON f.activityId = a.id
    WHERE f.userId = ?
    ORDER BY f.createdAt DESC
  `,
    )
    .all(Number(userId));

  res.json({
    success: true,
    data: feedbacks,
  });
});

router.post("/", (req: Request, res: Response) => {
  const { activityId, userId, rating, content } = req.body;

  if (!rating || rating < 1 || rating > 5) {
    res.status(400).json({ success: false, message: "评分必须在1-5之间" });
    return;
  }

  const checkin = db
    .prepare(
      `
    SELECT * FROM checkin_records 
    WHERE activityId = ? AND userId = ? AND status = 'checked_in'
  `,
    )
    .get(Number(activityId), Number(userId));

  if (!checkin) {
    res
      .status(400)
      .json({ success: false, message: "仅已签到用户可提交反馈" });
    return;
  }

  try {
    const stmt = db.prepare(`
      INSERT INTO activity_feedback (activityId, userId, rating, content)
      VALUES (?, ?, ?, ?)
    `);
    const result = stmt.run(
      Number(activityId),
      Number(userId),
      Number(rating),
      content || "",
    );

    res.json({
      success: true,
      data: { id: result.lastInsertRowid },
      message: "反馈提交成功",
    });
  } catch (err: any) {
    if (err.code === "SQLITE_CONSTRAINT") {
      res.status(400).json({ success: false, message: "您已提交过反馈" });
    } else {
      res.status(500).json({ success: false, message: err.message });
    }
  }
});

router.get("/check/:activityId/:userId", (req: Request, res: Response) => {
  const { activityId, userId } = req.params;

  const feedback = db
    .prepare(
      `
    SELECT * FROM activity_feedback WHERE activityId = ? AND userId = ?
  `,
    )
    .get(Number(activityId), Number(userId));

  res.json({
    success: true,
    data: feedback || null,
  });
});

export default router;
