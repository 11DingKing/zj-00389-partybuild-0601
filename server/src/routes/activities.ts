import { Router, Request, Response } from "express";
import db from "../db";
import { Activity, ActivityAuditRecord, AuditStatus } from "../types";

const router = Router();

function addRegistrationCount(activity: any) {
  const registered = db
    .prepare(
      `SELECT COUNT(*) as count FROM registrations 
       WHERE activityId = ? AND status = 'registered'`
    )
    .get(activity.id) as { count: number };

  const waitlisted = db
    .prepare(
      `SELECT COUNT(*) as count FROM registrations 
       WHERE activityId = ? AND status = 'waitlist'`
    )
    .get(activity.id) as { count: number };

  return {
    ...activity,
    registeredCount: registered.count,
    waitlistCount: waitlisted.count,
    hasQuota: registered.count < activity.quota,
  };
}

function addAuditRecords(activityId: number) {
  const records = db
    .prepare(
      `SELECT * FROM activity_audit_records 
       WHERE activityId = ? ORDER BY createdAt DESC`
    )
    .all(activityId) as ActivityAuditRecord[];
  return records;
}

// 管理端获取活动列表（包含所有审核状态）
router.get("/", (req: Request, res: Response) => {
  const {
    category,
    status,
    auditStatus,
    isUrgent,
    page = 1,
    pageSize = 10,
    clientVisible = "false",
  } = req.query;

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

  if (auditStatus && auditStatus !== "all") {
    whereClause.push("auditStatus = ?");
    params.push(auditStatus);
  }

  if (isUrgent === "true") {
    whereClause.push("isUrgent = 1");
  }

  if (clientVisible === "true") {
    whereClause.push("auditStatus = 'approved'");
  }

  const whereSql =
    whereClause.length > 0 ? "WHERE " + whereClause.join(" AND ") : "";

  const countStmt = db.prepare(
    `SELECT COUNT(*) as total FROM activities ${whereSql}`
  );
  const { total } = countStmt.get(...params) as { total: number };

  const offset = (Number(page) - 1) * Number(pageSize);
  const orderSql = clientVisible === "true"
    ? "ORDER BY isUrgent DESC, startTime DESC"
    : "ORDER BY isUrgent DESC, updatedAt DESC";

  const stmt = db.prepare(`
    SELECT * FROM activities ${whereSql}
    ${orderSql}
    LIMIT ? OFFSET ?
  `);
  const activities = stmt.all(
    ...params,
    Number(pageSize),
    offset
  ) as Activity[];

  const activitiesWithCount = activities.map(addRegistrationCount);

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

// 用户端获取活动列表（仅已通过审核的活动，紧急优先）
router.get("/client/list", (_req: Request, res: Response) => {
  const stmt = db.prepare(`
    SELECT * FROM activities 
    WHERE auditStatus = 'approved'
    ORDER BY isUrgent DESC, startTime DESC
    LIMIT 50
  `);
  const activities = stmt.all() as Activity[];
  const activitiesWithCount = activities.map(addRegistrationCount);

  res.json({
    success: true,
    data: activitiesWithCount,
  });
});

// 获取活动详情（含审核记录）
router.get("/:id", (req: Request, res: Response) => {
  const { id } = req.params;
  const activity = db
    .prepare("SELECT * FROM activities WHERE id = ?")
    .get(Number(id)) as Activity;

  if (!activity) {
    res.status(404).json({ success: false, message: "活动不存在" });
    return;
  }

  const activityWithCount = addRegistrationCount(activity);
  const auditRecords = addAuditRecords(Number(id));

  res.json({
    success: true,
    data: {
      ...activityWithCount,
      auditRecords,
    },
  });
});

// 获取活动审核记录
router.get("/:id/audit-records", (req: Request, res: Response) => {
  const { id } = req.params;
  const records = addAuditRecords(Number(id));

  res.json({
    success: true,
    data: records,
  });
});

// 创建活动草稿（普通管理员）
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
    isUrgent = 0,
    urgentReason = "",
    operatorName = "普通管理员",
    operatorRole = "normal_admin",
  } = req.body;

  const stmt = db.prepare(`
    INSERT INTO activities (title, category, description, location, startTime, endTime, quota, targetAudience, serviceHours, auditStatus, isUrgent, urgentReason)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'draft', ?, ?)
  `);

  const result = stmt.run(
    title,
    category,
    description,
    location,
    startTime,
    endTime,
    quota || 20,
    targetAudience || "",
    serviceHours || 0,
    isUrgent ? 1 : 0,
    urgentReason || ""
  );

  const activityId = Number(result.lastInsertRowid);

  db.prepare(`
    INSERT INTO activity_audit_records (activityId, action, operatorName, operatorRole, note)
    VALUES (?, 'submit', ?, ?, '创建活动草稿')
  `).run(activityId, operatorName, operatorRole);

  res.json({
    success: true,
    data: { id: activityId, auditStatus: "draft" },
  });
});

// 提交审核（草稿 -> 待审核）
router.post("/:id/submit", (req: Request, res: Response) => {
  const { id } = req.params;
  const {
    operatorName = "普通管理员",
    operatorRole = "normal_admin",
    note = "",
  } = req.body;

  const activity = db
    .prepare("SELECT auditStatus FROM activities WHERE id = ?")
    .get(Number(id)) as Activity;

  if (!activity) {
    res.status(404).json({ success: false, message: "活动不存在" });
    return;
  }

  if (activity.auditStatus !== "draft" && activity.auditStatus !== "rejected") {
    res.status(400).json({
      success: false,
      message: `当前状态为「${activity.auditStatus}」，不能提交审核`,
    });
    return;
  }

  db.prepare(
    `UPDATE activities SET auditStatus = 'pending', rejectReason = NULL, updatedAt = CURRENT_TIMESTAMP WHERE id = ?`
  ).run(Number(id));

  const action = activity.auditStatus === "rejected" ? "resubmit" : "submit";
  const actionNote =
    activity.auditStatus === "rejected" ? "修改后重新提交审核" : "提交审核";

  db.prepare(`
    INSERT INTO activity_audit_records (activityId, action, operatorName, operatorRole, note)
    VALUES (?, ?, ?, ?, ?)
  `).run(Number(id), action, operatorName, operatorRole, note || actionNote);

  res.json({
    success: true,
    message: "已提交审核，等待党建负责人审批",
    data: { auditStatus: "pending" },
  });
});

// 审核通过（待审核 -> 已通过）
router.post("/:id/approve", (req: Request, res: Response) => {
  const { id } = req.params;
  const {
    operatorName = "党建负责人",
    operatorRole = "party_leader",
    note = "",
  } = req.body;

  const activity = db
    .prepare("SELECT auditStatus, isUrgent FROM activities WHERE id = ?")
    .get(Number(id)) as Activity;

  if (!activity) {
    res.status(404).json({ success: false, message: "活动不存在" });
    return;
  }

  if (activity.auditStatus !== "pending") {
    res.status(400).json({
      success: false,
      message: `当前状态为「${activity.auditStatus}」，不能执行通过操作`,
    });
    return;
  }

  db.prepare(
    `UPDATE activities SET auditStatus = 'approved', auditNote = ?, updatedAt = CURRENT_TIMESTAMP WHERE id = ?`
  ).run(note || "", Number(id));

  let finalNote = "审核通过";
  if (activity.isUrgent) {
    finalNote += "（已标记为紧急活动，将优先展示）";
  }

  db.prepare(`
    INSERT INTO activity_audit_records (activityId, action, operatorName, operatorRole, note)
    VALUES (?, 'approve', ?, ?, ?)
  `).run(Number(id), operatorName, operatorRole, note || finalNote);

  res.json({
    success: true,
    message: "审核通过，活动已对家政人员可见",
    data: { auditStatus: "approved" },
  });
});

// 审核驳回（待审核 -> 已驳回，需填写原因）
router.post("/:id/reject", (req: Request, res: Response) => {
  const { id } = req.params;
  const {
    reason,
    operatorName = "党建负责人",
    operatorRole = "party_leader",
    note = "",
  } = req.body;

  if (!reason || reason.trim() === "") {
    res.status(400).json({
      success: false,
      message: "请填写驳回原因",
    });
    return;
  }

  const activity = db
    .prepare("SELECT auditStatus FROM activities WHERE id = ?")
    .get(Number(id)) as Activity;

  if (!activity) {
    res.status(404).json({ success: false, message: "活动不存在" });
    return;
  }

  if (activity.auditStatus !== "pending") {
    res.status(400).json({
      success: false,
      message: `当前状态为「${activity.auditStatus}」，不能执行驳回操作`,
    });
    return;
  }

  db.prepare(
    `UPDATE activities SET auditStatus = 'rejected', rejectReason = ?, auditNote = ?, updatedAt = CURRENT_TIMESTAMP WHERE id = ?`
  ).run(reason, note || "", Number(id));

  db.prepare(`
    INSERT INTO activity_audit_records (activityId, action, operatorName, operatorRole, reason, note)
    VALUES (?, 'reject', ?, ?, ?, ?)
  `).run(Number(id), operatorName, operatorRole, reason, note || "");

  res.json({
    success: true,
    message: "已驳回，请通知管理员修改后重新提交",
    data: { auditStatus: "rejected", rejectReason: reason },
  });
});

// 更新活动（草稿/驳回状态可编辑）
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
    isUrgent,
    urgentReason,
  } = req.body;

  const activity = db
    .prepare("SELECT * FROM activities WHERE id = ?")
    .get(Number(id)) as Activity;

  if (!activity) {
    res.status(404).json({ success: false, message: "活动不存在" });
    return;
  }

  const stmt = db.prepare(`
    UPDATE activities SET
      title = ?, category = ?, description = ?, location = ?,
      startTime = ?, endTime = ?, quota = ?, targetAudience = ?,
      serviceHours = ?, status = ?, 
      isUrgent = COALESCE(?, isUrgent),
      urgentReason = COALESCE(?, urgentReason),
      updatedAt = CURRENT_TIMESTAMP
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
    status || activity.status,
    isUrgent !== undefined ? (isUrgent ? 1 : 0) : null,
    urgentReason !== undefined ? urgentReason : null,
    Number(id)
  );

  res.json({ success: true, message: "更新成功" });
});

// 切换紧急状态（已通过的活动也可设置，需记录）
router.post("/:id/toggle-urgent", (req: Request, res: Response) => {
  const { id } = req.params;
  const {
    isUrgent,
    urgentReason = "",
    operatorName = "党建负责人",
    operatorRole = "party_leader",
    note = "",
  } = req.body;

  const activity = db
    .prepare("SELECT * FROM activities WHERE id = ?")
    .get(Number(id)) as Activity;

  if (!activity) {
    res.status(404).json({ success: false, message: "活动不存在" });
    return;
  }

  const newUrgent = isUrgent ? 1 : 0;
  db.prepare(
    `UPDATE activities SET isUrgent = ?, urgentReason = ?, updatedAt = CURRENT_TIMESTAMP WHERE id = ?`
  ).run(newUrgent, urgentReason || "", Number(id));

  const actionNote = newUrgent
    ? `标记为紧急活动${urgentReason ? `：${urgentReason}` : ""}`
    : "取消紧急标记";

  db.prepare(`
    INSERT INTO activity_audit_records (activityId, action, operatorName, operatorRole, note)
    VALUES (?, ?, ?, ?, ?)
  `).run(
    Number(id),
    "submit",
    operatorName,
    operatorRole,
    note || actionNote
  );

  res.json({
    success: true,
    message: actionNote,
    data: { isUrgent: newUrgent, urgentReason: urgentReason || "" },
  });
});

// 删除活动
router.delete("/:id", (req: Request, res: Response) => {
  const { id } = req.params;
  db.prepare("DELETE FROM activities WHERE id = ?").run(Number(id));
  res.json({ success: true, message: "删除成功" });
});

export default router;
