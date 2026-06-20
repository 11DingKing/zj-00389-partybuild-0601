import { Router, Request, Response } from "express";
import db from "../db";

const router = Router();

function generateCertificateNo(): string {
  const date = new Date();
  const ymd =
    date.getFullYear().toString() +
    String(date.getMonth() + 1).padStart(2, "0") +
    String(date.getDate()).padStart(2, "0");
  const random = Math.floor(Math.random() * 10000)
    .toString()
    .padStart(4, "0");
  return `RJZY${ymd}${random}`;
}

router.get("/", (req: Request, res: Response) => {
  const { status, activityId, page = 1, pageSize = 20 } = req.query;

  let whereClause: string[] = [];
  let params: any[] = [];

  if (status && status !== "all") {
    whereClause.push("c.status = ?");
    params.push(status);
  }

  if (activityId && activityId !== "all") {
    whereClause.push("c.activityId = ?");
    params.push(Number(activityId));
  }

  const whereSql =
    whereClause.length > 0 ? "WHERE " + whereClause.join(" AND ") : "";

  const countStmt = db.prepare(
    `SELECT COUNT(*) as total FROM volunteer_certificates c ${whereSql}`,
  );
  const { total } = countStmt.get(...params) as { total: number };

  const offset = (Number(page) - 1) * Number(pageSize);
  const stmt = db.prepare(`
    SELECT c.*, a.title as activityTitle, a.category, a.startTime, a.endTime, a.location,
           u.name, u.phone, u.isPartyMember
    FROM volunteer_certificates c
    JOIN activities a ON c.activityId = a.id
    JOIN users u ON c.userId = u.id
    ${whereSql}
    ORDER BY c.generatedAt DESC
    LIMIT ? OFFSET ?
  `);

  const certificates = stmt.all(
    ...params,
    Number(pageSize),
    offset,
  );

  res.json({
    success: true,
    data: {
      list: certificates,
      total,
      page: Number(page),
      pageSize: Number(pageSize),
    },
  });
});

router.get("/user/:userId", (req: Request, res: Response) => {
  const { userId } = req.params;
  const { status } = req.query;

  let whereClause = "c.userId = ?";
  let params: any[] = [Number(userId)];

  if (status && status !== "all") {
    whereClause += " AND c.status = ?";
    params.push(status);
  }

  const certificates = db
    .prepare(
      `
    SELECT c.*, a.title as activityTitle, a.category, a.startTime, a.endTime, a.location
    FROM volunteer_certificates c
    JOIN activities a ON c.activityId = a.id
    WHERE ${whereClause}
    ORDER BY c.generatedAt DESC
  `,
    )
    .all(...params);

  res.json({
    success: true,
    data: certificates,
  });
});

router.get("/:id", (req: Request, res: Response) => {
  const { id } = req.params;

  const certificate = db
    .prepare(
      `
    SELECT c.*, a.title as activityTitle, a.category, a.startTime, a.endTime, a.location,
           a.description, u.name, u.phone, u.idCard, u.isPartyMember
    FROM volunteer_certificates c
    JOIN activities a ON c.activityId = a.id
    JOIN users u ON c.userId = u.id
    WHERE c.id = ?
  `,
    )
    .get(Number(id));

  if (!certificate) {
    res.status(404).json({ success: false, message: "证明不存在" });
    return;
  }

  res.json({ success: true, data: certificate });
});

router.post("/generate", (req: Request, res: Response) => {
  const { activityId, userIds } = req.body;

  const activity = db
    .prepare("SELECT * FROM activities WHERE id = ?")
    .get(Number(activityId));

  if (!activity) {
    res.status(404).json({ success: false, message: "活动不存在" });
    return;
  }

  if ((activity as any).status !== "completed") {
    res.status(400).json({ success: false, message: "仅已结束活动可生成证明" });
    return;
  }

  let usersToProcess: number[] = [];
  if (userIds && userIds.length > 0) {
    usersToProcess = userIds;
  } else {
    const checkedIn = db
      .prepare(
        `
      SELECT userId FROM checkin_records 
      WHERE activityId = ? AND status = 'checked_in'
    `,
      )
      .all(Number(activityId));
    usersToProcess = checkedIn.map((r: any) => r.userId);
  }

  let generatedCount = 0;
  let skippedCount = 0;

  const insertStmt = db.prepare(`
    INSERT INTO volunteer_certificates (activityId, userId, serviceHours, certificateNo, status)
    VALUES (?, ?, ?, ?, 'pending')
  `);

  const tx = db.transaction((users: number[]) => {
    for (const userId of users) {
      const existing = db
        .prepare(
          `
        SELECT id FROM volunteer_certificates WHERE activityId = ? AND userId = ?
      `,
        )
        .get(Number(activityId), userId);

      if (existing) {
        skippedCount++;
        continue;
      }

      const checkin = db
        .prepare(
          `
        SELECT serviceHours FROM checkin_records 
        WHERE activityId = ? AND userId = ? AND status = 'checked_in'
      `,
        )
        .get(Number(activityId), userId);

      if (!checkin) {
        skippedCount++;
        continue;
      }

      const hours =
        (checkin as any).serviceHours > 0
          ? (checkin as any).serviceHours
          : (activity as any).serviceHours || 0;

      if (hours <= 0) {
        skippedCount++;
        continue;
      }

      insertStmt.run(
        Number(activityId),
        userId,
        hours,
        generateCertificateNo(),
      );
      generatedCount++;
    }
  });

  try {
    tx(usersToProcess);
    res.json({
      success: true,
      message: `成功生成 ${generatedCount} 份证明${skippedCount > 0 ? `，跳过 ${skippedCount} 份` : ""}`,
      data: { generatedCount, skippedCount },
    });
  } catch (err: any) {
    res.status(500).json({ success: false, message: err.message });
  }
});

router.post("/:id/approve", (req: Request, res: Response) => {
  const { id } = req.params;
  const { approver = "管理员" } = req.body;

  const stmt = db.prepare(`
    UPDATE volunteer_certificates 
    SET status = 'approved', approvedAt = CURRENT_TIMESTAMP, approver = ?
    WHERE id = ?
  `);

  const result = stmt.run(approver, Number(id));

  if (result.changes === 0) {
    res.status(404).json({ success: false, message: "证明不存在" });
    return;
  }

  res.json({ success: true, message: "审核通过" });
});

router.post("/:id/reject", (req: Request, res: Response) => {
  const { id } = req.params;
  const { rejectReason } = req.body;

  if (!rejectReason) {
    res.status(400).json({ success: false, message: "请填写拒绝原因" });
    return;
  }

  const stmt = db.prepare(`
    UPDATE volunteer_certificates 
    SET status = 'rejected', rejectReason = ?
    WHERE id = ?
  `);

  const result = stmt.run(rejectReason, Number(id));

  if (result.changes === 0) {
    res.status(404).json({ success: false, message: "证明不存在" });
    return;
  }

  res.json({ success: true, message: "已驳回" });
});

router.post("/batch-approve", (req: Request, res: Response) => {
  const { ids, approver = "管理员" } = req.body;

  if (!ids || ids.length === 0) {
    res.status(400).json({ success: false, message: "请选择要审核的证明" });
    return;
  }

  const placeholders = ids.map(() => "?").join(",");
  const stmt = db.prepare(`
    UPDATE volunteer_certificates 
    SET status = 'approved', approvedAt = CURRENT_TIMESTAMP, approver = ?
    WHERE id IN (${placeholders}) AND status = 'pending'
  `);

  const result = stmt.run(approver, ...ids);

  res.json({
    success: true,
    message: `已通过 ${result.changes} 份证明`,
    data: { count: result.changes },
  });
});

export default router;
