import { Router, Request, Response } from "express";
import db from "../db";
import { Activity } from "../types";

const router = Router();

// 获取活动列表
router.get("/", (req: Request, res: Response) => {
  const { category, status, page = 1, pageSize = 10 } = req.query;

  let whereClause: string[] = [];
  let params: any[] = [];

  if (category && category !== "all") {
    whereClause.push("category = ?");
    params.push(category);
  }

  if (status && status !== "all") {
    whereClause.push("status = ?");
    params.push(status);
  }

  const whereSql =
    whereClause.length > 0 ? "WHERE " + whereClause.join(" AND ") : "";

  const countStmt = db.prepare(
    `SELECT COUNT(*) as total FROM activities ${whereSql}`,
  );
  const { total } = countStmt.get(...params) as { total: number };

  const offset = (Number(page) - 1) * Number(pageSize);
  const stmt = db.prepare(`
    SELECT * FROM activities ${whereSql}
    ORDER BY startTime DESC
    LIMIT ? OFFSET ?
  `);
  const activities = stmt.all(
    ...params,
    Number(pageSize),
    offset,
  ) as Activity[];

  // 为每个活动添加报名人数
  const activitiesWithCount = activities.map((activity) => {
    const registered = db
      .prepare(
        `
      SELECT COUNT(*) as count FROM registrations 
      WHERE activityId = ? AND status = 'registered'
    `,
      )
      .get(activity.id) as { count: number };

    const waitlisted = db
      .prepare(
        `
      SELECT COUNT(*) as count FROM registrations 
      WHERE activityId = ? AND status = 'waitlist'
    `,
      )
      .get(activity.id) as { count: number };

    return {
      ...activity,
      registeredCount: registered.count,
      waitlistCount: waitlisted.count,
      hasQuota: registered.count < activity.quota,
    };
  });

  res.json({
    success: true,
    data: {
      list: activitiesWithCount,
      total,
      page: Number(page),
      pageSize: Number(pageSize),
    },
  });
});

// 获取活动详情
router.get("/:id", (req: Request, res: Response) => {
  const { id } = req.params;
  const activity = db
    .prepare("SELECT * FROM activities WHERE id = ?")
    .get(Number(id)) as Activity;

  if (!activity) {
    res.status(404).json({ success: false, message: "活动不存在" });
    return;
  }

  const registered = db
    .prepare(
      `
    SELECT COUNT(*) as count FROM registrations 
    WHERE activityId = ? AND status = 'registered'
  `,
    )
    .get(Number(id)) as { count: number };

  const waitlisted = db
    .prepare(
      `
    SELECT COUNT(*) as count FROM registrations 
    WHERE activityId = ? AND status = 'waitlist'
  `,
    )
    .get(Number(id)) as { count: number };

  res.json({
    success: true,
    data: {
      ...activity,
      registeredCount: registered.count,
      waitlistCount: waitlisted.count,
      hasQuota: registered.count < activity.quota,
    },
  });
});

// 创建活动
router.post("/", (req: Request, res: Response) => {
  const {
    title,
    category,
    description,
    location,
    startTime,
    endTime,
    quota,
    targetAudience,
    serviceHours,
  } = req.body;

  const stmt = db.prepare(`
    INSERT INTO activities (title, category, description, location, startTime, endTime, quota, targetAudience, serviceHours)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);

  const result = stmt.run(
    title,
    category,
    description,
    location,
    startTime,
    endTime,
    quota,
    targetAudience,
    serviceHours || 0,
  );

  res.json({
    success: true,
    data: { id: result.lastInsertRowid },
  });
});

// 更新活动
router.put("/:id", (req: Request, res: Response) => {
  const { id } = req.params;
  const {
    title,
    category,
    description,
    location,
    startTime,
    endTime,
    quota,
    targetAudience,
    serviceHours,
    status,
  } = req.body;

  const stmt = db.prepare(`
    UPDATE activities SET
      title = ?, category = ?, description = ?, location = ?,
      startTime = ?, endTime = ?, quota = ?, targetAudience = ?,
      serviceHours = ?, status = ?, updatedAt = CURRENT_TIMESTAMP
    WHERE id = ?
  `);

  stmt.run(
    title,
    category,
    description,
    location,
    startTime,
    endTime,
    quota,
    targetAudience,
    serviceHours || 0,
    status || "upcoming",
    Number(id),
  );

  res.json({ success: true, message: "更新成功" });
});

// 删除活动
router.delete("/:id", (req: Request, res: Response) => {
  const { id } = req.params;
  db.prepare("DELETE FROM activities WHERE id = ?").run(Number(id));
  res.json({ success: true, message: "删除成功" });
});

export default router;
