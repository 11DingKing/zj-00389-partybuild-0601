import http from "http";
import db from "../src/db";

const BASE_URL = "http://localhost:3001";
const TEST_PREFIX = "__REGTEST__";
const COLOR_GREEN = "\x1b[32m";
const COLOR_RED = "\x1b[31m";
const COLOR_YELLOW = "\x1b[33m";
const COLOR_CYAN = "\x1b[36m";
const COLOR_RESET = "\x1b[0m";

type Snapshot = {
  totalActivities: number;
  totalRegistrations: number;
  totalUsers: number;
  totalCheckins: number;
  totalCertificates: number;
  totalHours: number;
  volunteerApprovedCerts: number;
};

type TestUser = { id: number; name: string; phone: string };
type TestActivity = { id: number; title: string };

let passCount = 0;
let failCount = 0;
const failures: string[] = [];

function log(msg: string, color = "") {
  const ts = new Date().toISOString().substring(11, 19);
  console.log(`${color}[${ts}] ${msg}${COLOR_RESET}`);
}

function expectEqual<T>(actual: T, expected: T, msg: string) {
  if (actual !== expected) {
    throw new Error(
      `${msg} — 期望 ${JSON.stringify(expected)}, 实际 ${JSON.stringify(actual)}`,
    );
  }
}

function expectTruthy(v: any, msg: string) {
  if (!v) throw new Error(`${msg} — 应为真值，实际 ${JSON.stringify(v)}`);
}

function expectContains(str: string, substr: string, msg: string) {
  if (!str.includes(substr)) {
    throw new Error(`${msg} — "${str}" 不包含 "${substr}"`);
  }
}

function request<T = any>(
  path: string,
  options: {
    method?: string;
    body?: any;
  } = {},
): Promise<T & { __status?: number }> {
  return new Promise((resolve, reject) => {
    const url = new URL(path, BASE_URL);
    const data = options.body ? JSON.stringify(options.body) : null;
    const req = http.request(
      {
        hostname: url.hostname,
        port: url.port,
        path: url.pathname + url.search,
        method: options.method || "GET",
        headers: {
          "Content-Type": "application/json",
          ...(data ? { "Content-Length": Buffer.byteLength(data) } : {}),
        },
      },
      (res) => {
        let raw = "";
        res.on("data", (chunk) => (raw += chunk));
        res.on("end", () => {
          try {
            const parsed: any = raw ? JSON.parse(raw) : {};
            if (res.statusCode && res.statusCode >= 400) {
              parsed.__status = res.statusCode;
            }
            resolve(parsed);
          } catch (e) {
            reject(new Error(`Invalid JSON response: ${raw.substring(0, 200)}`));
          }
        });
      },
    );
    req.on("error", reject);
    if (data) req.write(data);
    req.end();
  });
}

function sleep(ms: number) {
  return new Promise((r) => setTimeout(r, ms));
}

function takeSnapshot(): Snapshot {
  const totalActivities = (
    db.prepare("SELECT COUNT(*) as c FROM activities").get() as any
  ).c;
  const totalRegistrations = (
    db.prepare("SELECT COUNT(*) as c FROM registrations").get() as any
  ).c;
  const totalUsers = (db.prepare("SELECT COUNT(*) as c FROM users").get() as any)
    .c;
  const totalCheckins = (
    db.prepare("SELECT COUNT(*) as c FROM checkin_records").get() as any
  ).c;
  const totalCertificates = (
    db.prepare("SELECT COUNT(*) as c FROM volunteer_certificates").get() as any
  ).c;
  const totalHours = (
    db.prepare(
      "SELECT COALESCE(SUM(serviceHours),0) as t FROM checkin_records WHERE status='checked_in'",
    ).get() as any
  ).t;
  const volunteerApprovedCerts = (
    db.prepare(
      "SELECT COUNT(*) as c FROM volunteer_certificates WHERE status='approved'",
    ).get() as any
  ).c;
  return {
    totalActivities,
    totalRegistrations,
    totalUsers,
    totalCheckins,
    totalCertificates,
    totalHours,
    volunteerApprovedCerts,
  };
}

function assertSnapshotsEqual(before: Snapshot, after: Snapshot, label: string) {
  const keys = Object.keys(before) as (keyof Snapshot)[];
  const diffs: string[] = [];
  for (const k of keys) {
    if (before[k] !== after[k]) {
      diffs.push(`${k}: ${before[k]} → ${after[k]}`);
    }
  }
  if (diffs.length > 0) {
    throw new Error(`[${label}] 清理不完整，差异: ${diffs.join("; ")}`);
  }
}

async function createTestUsers(count: number): Promise<TestUser[]> {
  const users: TestUser[] = [];
  const salt = String(Math.floor(Math.random() * 90000) + 10000);
  for (let i = 0; i < count; i++) {
    const name = `${TEST_PREFIX}用户${salt}${i}`;
    const phone = `9${salt}${String(i).padStart(4, "0")}`.slice(0, 11);
    const res = await request("/api/users", {
      method: "POST",
      body: {
        name,
        phone,
        idCard: `TEST${salt}${i}${Date.now()}`,
        isPartyMember: i % 2 === 0 ? 1 : 0,
      },
    });
    if (!(res as any).success) {
      throw new Error(`创建测试用户失败: ${(res as any).message}`);
    }
    users.push({ id: (res as any).data.id, name, phone });
  }
  return users;
}

async function createTestActivity(
  opts: Partial<{
    title: string;
    category: string;
    quota: number;
    serviceHours: number;
    startOffsetHours: number;
  }> = {},
): Promise<TestActivity> {
  const salt = String(Math.floor(Math.random() * 90000) + 10000);
  const title = opts.title || `${TEST_PREFIX}活动${salt}`;
  const now = new Date();
  const offsetMs = (opts.startOffsetHours ?? 72) * 3600 * 1000;
  const startTime = new Date(now.getTime() + offsetMs)
    .toISOString()
    .slice(0, 19)
    .replace("T", " ");
  const endTime = new Date(now.getTime() + offsetMs + 3 * 3600 * 1000)
    .toISOString()
    .slice(0, 19)
    .replace("T", " ");

  const draft = await request("/api/activities", {
    method: "POST",
    body: {
      title,
      category: opts.category || "volunteer_service",
      description: `${TEST_PREFIX}回归测试活动描述`,
      location: `${TEST_PREFIX}测试地点`,
      startTime,
      endTime,
      quota: opts.quota ?? 3,
      targetAudience: "测试人员",
      serviceHours: opts.serviceHours ?? 3,
      operatorName: `${TEST_PREFIX}管理员`,
      operatorRole: "normal_admin",
    },
  });
  if (!(draft as any).success) {
    throw new Error(`创建活动草稿失败: ${(draft as any).message}`);
  }
  const activityId = (draft as any).data.id;

  const submit = await request(`/api/activities/${activityId}/submit`, {
    method: "POST",
    body: {
      operatorName: `${TEST_PREFIX}管理员`,
      operatorRole: "normal_admin",
      note: `${TEST_PREFIX}提交审核`,
    },
  });
  if (!(submit as any).success) {
    throw new Error(`提交审核失败: ${(submit as any).message}`);
  }

  const approve = await request(`/api/activities/${activityId}/approve`, {
    method: "POST",
    body: {
      operatorName: `${TEST_PREFIX}党建负责人`,
      operatorRole: "party_leader",
      note: `${TEST_PREFIX}审核通过`,
    },
  });
  if (!(approve as any).success) {
    throw new Error(`审核通过失败: ${(approve as any).message}`);
  }

  return { id: activityId, title };
}

function cleanupTestData() {
  const testUserIds = db
    .prepare(`SELECT id FROM users WHERE name LIKE '${TEST_PREFIX}%'`)
    .all()
    .map((r: any) => r.id);

  const testActivityIds = db
    .prepare(`SELECT id FROM activities WHERE title LIKE '${TEST_PREFIX}%'`)
    .all()
    .map((r: any) => r.id);

  const del = db.transaction(() => {
    if (testActivityIds.length > 0) {
      const ph = testActivityIds.map(() => "?").join(",");
      db.prepare(
        `DELETE FROM activity_feedback WHERE activityId IN (${ph})`,
      ).run(...testActivityIds);
      db.prepare(
        `DELETE FROM checkin_records WHERE activityId IN (${ph})`,
      ).run(...testActivityIds);
      db.prepare(
        `DELETE FROM registrations WHERE activityId IN (${ph})`,
      ).run(...testActivityIds);
      db.prepare(
        `DELETE FROM volunteer_certificates WHERE activityId IN (${ph})`,
      ).run(...testActivityIds);
      db.prepare(
        `DELETE FROM activity_audit_records WHERE activityId IN (${ph})`,
      ).run(...testActivityIds);
      db.prepare(`DELETE FROM activities WHERE id IN (${ph})`).run(
        ...testActivityIds,
      );
    }

    if (testUserIds.length > 0) {
      const ph = testUserIds.map(() => "?").join(",");
      db.prepare(
        `DELETE FROM activity_feedback WHERE userId IN (${ph})`,
      ).run(...testUserIds);
      db.prepare(`DELETE FROM checkin_records WHERE userId IN (${ph})`).run(
        ...testUserIds,
      );
      db.prepare(`DELETE FROM registrations WHERE userId IN (${ph})`).run(
        ...testUserIds,
      );
      db.prepare(
        `DELETE FROM volunteer_certificates WHERE userId IN (${ph})`,
      ).run(...testUserIds);
      db.prepare(`DELETE FROM users WHERE id IN (${ph})`).run(...testUserIds);
    }
  });

  del();
}

async function waitForServer(timeoutMs = 15000): Promise<void> {
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    try {
      const r = await request("/api/health");
      if ((r as any).success) return;
    } catch (_e) {}
    await sleep(500);
  }
  throw new Error(
    "无法连接到测试服务器，请先在端口 3001 启动后端 (cd server && npm run dev)",
  );
}

async function runTest(
  name: string,
  fn: () => Promise<void> | void,
): Promise<boolean> {
  log(`▶ 开始测试: ${name}`, COLOR_CYAN);
  const testSnapshot = takeSnapshot();
  try {
    await fn();
    passCount++;
    log(`✓ PASS: ${name}`, COLOR_GREEN);
    return true;
  } catch (err: any) {
    failCount++;
    const msg = err?.message || String(err);
    failures.push(`[FAIL] ${name}: ${msg}`);
    log(`✗ FAIL: ${name}\n    └─ ${msg}`, COLOR_RED);
    return false;
  } finally {
    try {
      cleanupTestData();
      const _snap = takeSnapshot();
      assertSnapshotsEqual(testSnapshot, _snap, `${name}@强制清理`);
    } catch (cleanupErr: any) {
      log(`  ⚠ 清理校验警告: ${cleanupErr.message}`, COLOR_YELLOW);
    }
  }
}

async function runSuite(
  suiteName: string,
  tests: { name: string; fn: () => Promise<void> | void }[],
) {
  log(`\n╔══════════════════════════════════════════════╗`, COLOR_YELLOW);
  log(`║ 测试套件: ${suiteName}`, COLOR_YELLOW);
  log(`╚══════════════════════════════════════════════╝`, COLOR_YELLOW);

  for (const t of tests) {
    await runTest(t.name, t.fn);
  }
}

async function testFullLifecycle() {
  const globalSnapshot = takeSnapshot();

  const users = await createTestUsers(6);
  const [u1, u2, u3, u4, u5, u6] = users;
  const activity = await createTestActivity({
    quota: 3,
    serviceHours: 4,
    category: "volunteer_service",
  });

  const beforeStats = (await request("/api/statistics")).data as any;

  const reg1 = await request("/api/registrations", {
    method: "POST",
    body: { activityId: activity.id, userId: u1.id },
  });
  expectEqual(reg1.data.status, "registered", "U1报名应为正式");

  const reg2 = await request("/api/registrations", {
    method: "POST",
    body: { activityId: activity.id, userId: u2.id },
  });
  expectEqual(reg2.data.status, "registered", "U2报名应为正式");

  const reg3 = await request("/api/registrations", {
    method: "POST",
    body: { activityId: activity.id, userId: u3.id },
  });
  expectEqual(reg3.data.status, "registered", "U3报名应为正式");

  const reg4 = await request("/api/registrations", {
    method: "POST",
    body: { activityId: activity.id, userId: u4.id },
  });
  expectEqual(reg4.data.status, "waitlist", "U4满额后应为候补");
  expectEqual(reg4.data.waitlistOrder, 1, "U4候补顺序应为1");

  const reg5 = await request("/api/registrations", {
    method: "POST",
    body: { activityId: activity.id, userId: u5.id },
  });
  expectEqual(reg5.data.status, "waitlist", "U5应为候补");
  expectEqual(reg5.data.waitlistOrder, 2, "U5候补顺序应为2");

  const reg6 = await request("/api/registrations", {
    method: "POST",
    body: { activityId: activity.id, userId: u6.id },
  });
  expectEqual(reg6.data.status, "waitlist", "U6应为候补");
  expectEqual(reg6.data.waitlistOrder, 3, "U6候补顺序应为3");

  const clientList = (await request("/api/activities/client/list")).data as any[];
  const actView = clientList.find((a) => a.id === activity.id);
  expectTruthy(actView, "用户端列表应包含活动");
  expectEqual(actView.registeredCount, 3, "用户端正式报名数应为3");
  expectEqual(actView.waitlistCount, 3, "用户端候补数应为3");
  expectEqual(actView.hasQuota, false, "用户端 hasQuota 应为 false");

  const detailBefore = (await request(`/api/activities/${activity.id}`)).data;
  expectEqual(detailBefore.registeredCount, 3, "详情-正式3");
  expectEqual(detailBefore.waitlistCount, 3, "详情-候补3");

  const cancel = await request("/api/registrations/cancel", {
    method: "POST",
    body: { activityId: activity.id, userId: u2.id },
  });
  expectTruthy(cancel.success, "U2取消报名应成功");

  const detailAfterCancel = (await request(`/api/activities/${activity.id}`))
    .data;
  expectEqual(
    detailAfterCancel.registeredCount,
    3,
    "取消后，候补转正，正式数仍为3",
  );
  expectEqual(
    detailAfterCancel.waitlistCount,
    2,
    "取消后，候补数减1，变为2",
  );

  const regListAfter = (
    await request(`/api/registrations/activity/${activity.id}`)
  ).data as any[];
  const u4Rec = regListAfter.find((r) => r.userId === u4.id);
  expectTruthy(u4Rec, "U4报名记录应存在");
  expectEqual(u4Rec.status, "registered", "U4应自动转正为正式");

  const u5Rec = regListAfter.find((r) => r.userId === u5.id);
  expectEqual(u5Rec.status, "waitlist", "U5仍为候补");
  expectEqual(u5Rec.waitlistOrder, 1, "U5候补顺序变为1");

  const u6Rec = regListAfter.find((r) => r.userId === u6.id);
  expectEqual(u6Rec.status, "waitlist", "U6仍为候补");
  expectEqual(u6Rec.waitlistOrder, 2, "U6候补顺序变为2");

  const checkin1 = await request("/api/checkin", {
    method: "POST",
    body: { activityId: activity.id, userId: u1.id },
  });
  expectTruthy(checkin1.success, "U1签到应成功");
  expectEqual(checkin1.data.serviceHours, 4, "U1签到时长=活动定义4h");

  const checkin3 = await request("/api/checkin", {
    method: "POST",
    body: { activityId: activity.id, userId: u3.id, serviceHours: 3.5 },
  });
  expectTruthy(checkin3.success, "U3签到应成功");
  expectEqual(checkin3.data.serviceHours, 3.5, "U3自定义时长3.5h");

  const checkin4 = await request("/api/checkin", {
    method: "POST",
    body: { activityId: activity.id, userId: u4.id },
  });
  expectTruthy(checkin4.success, "U4转正后签到应成功");

  const beforeMidStats = (await request("/api/statistics")).data as any;
  expectTruthy(
    beforeMidStats.totalVolunteerHours > beforeStats.totalVolunteerHours,
    "签到后总志愿时长应增加",
  );

  await request(`/api/activities/${activity.id}`, {
    method: "PUT",
    body: {
      title: activity.title,
      category: "volunteer_service",
      description: `${TEST_PREFIX}描述`,
      location: `${TEST_PREFIX}地点`,
      startTime: detailBefore.startTime,
      endTime: detailBefore.endTime,
      quota: 3,
      targetAudience: "测试人员",
      serviceHours: 4,
      status: "completed",
    },
  });

  const gen = await request("/api/certificates/generate", {
    method: "POST",
    body: { activityId: activity.id },
  });
  expectTruthy(gen.success, "生成证书应成功");
  expectEqual(gen.data.generatedCount, 3, "3人签到应生成3份证书");

  const certList1 = (
    await request(`/api/certificates?activityId=${activity.id}`)
  ).data.list as any[];
  expectEqual(certList1.length, 3, "应生成3份证书");

  const pendingCerts = certList1.filter((c) => c.status === "pending");
  expectEqual(pendingCerts.length, 3, "证书初始状态应为pending");

  for (const c of certList1) {
    const appr = await request(`/api/certificates/${c.id}/approve`, {
      method: "POST",
      body: { approver: `${TEST_PREFIX}管理员` },
    });
    expectTruthy(appr.success, `证书 ${c.id} 审核通过应成功`);
  }

  const certListApproved = (
    await request(`/api/certificates/user/${u1.id}`)
  ).data as any[];
  const u1Cert = certListApproved.find((c) => c.activityId === activity.id);
  expectTruthy(u1Cert, "U1个人档案应包含证书");
  expectEqual(u1Cert.status, "approved", "U1证书应为approved");
  expectEqual(u1Cert.serviceHours, 4, "U1证书时长应匹配");

  const growth1 = (await request(`/api/growth/${u1.id}`)).data as any;
  expectTruthy(growth1.totalActivities >= 1, "U1成长档案活动数≥1");
  expectTruthy(growth1.totalCheckins >= 1, "U1成长档案签到数≥1");
  expectTruthy(
    growth1.totalVolunteerHours >= 4,
    "U1成长档案时长≥4",
  );
  expectTruthy(growth1.totalCertificates >= 1, "U1证书数≥1");

  const growthCat1 = growth1.byCategory.find(
    (x: any) => x.category === "volunteer_service",
  );
  expectTruthy(growthCat1, "U1应包含志愿服务分类统计");
  expectTruthy(
    growthCat1.hours >= 4,
    "U1志愿服务分类时长≥4",
  );

  const userStats = (await request(`/api/statistics/user/${u1.id}`)).data as any;
  expectTruthy(
    userStats.totalVolunteerHours >= 4,
    "U1个人统计时长≥4",
  );

  const afterStats = (await request("/api/statistics")).data as any;
  expectTruthy(
    afterStats.totalRegistrations > beforeStats.totalRegistrations,
    "总报名数应增加",
  );
  expectTruthy(
    afterStats.totalVolunteerHours > beforeStats.totalVolunteerHours,
    "总志愿时长应增加",
  );
  expectTruthy(
    afterStats.certificateStats.total > beforeStats.certificateStats?.total ||
      beforeStats.certificateStats === undefined,
    "证书总数应增加",
  );

  const brandStats = afterStats.brandEffectiveness.find(
    (b: any) => b.category === "volunteer_service",
  );
  expectTruthy(brandStats, "分类统计应包含志愿服务");
  expectTruthy(
    brandStats.totalHours > (beforeStats.brandEffectiveness?.find(
      (b: any) => b.category === "volunteer_service",
    )?.totalHours ?? 0),
    "分类统计总时长应增加",
  );

  cleanupTestData();

  const finalSnapshot = takeSnapshot();
  assertSnapshotsEqual(globalSnapshot, finalSnapshot, "全链路测试");
}

async function testConcurrentRaceLastSlot() {
  const globalSnapshot = takeSnapshot();
  const users = await createTestUsers(5);
  const activity = await createTestActivity({ quota: 1 });

  const results = await Promise.all(
    users.map((u) =>
      request("/api/registrations", {
        method: "POST",
        body: { activityId: activity.id, userId: u.id },
      }),
    ),
  );

  const registered = results.filter((r) => r.data?.status === "registered");
  const waitlisted = results.filter((r) => r.data?.status === "waitlist");

  expectEqual(registered.length, 1, "并发抢最后名额，应只有1人正式");
  expectEqual(waitlisted.length, 4, "其余4人应为候补");

  const orders = waitlisted
    .map((r) => r.data?.waitlistOrder)
    .filter((x) => x != null);
  expectEqual(orders.length, 4, "4个候补都应有顺序号");
  const uniqueOrders = new Set(orders);
  expectEqual(uniqueOrders.size, 4, "候补顺序号应互不重复");

  const dbCount = (
    db
      .prepare(
        `SELECT COUNT(*) as c FROM registrations WHERE activityId=? AND status='registered'`,
      )
      .get(activity.id) as any
  ).c;
  expectEqual(dbCount, 1, "DB中正式名额也只能是1");

  cleanupTestData();
  const finalSnapshot = takeSnapshot();
  assertSnapshotsEqual(globalSnapshot, finalSnapshot, "并发抢名额");
}

async function testWaitlistCannotCheckin() {
  const globalSnapshot = takeSnapshot();
  const users = await createTestUsers(3);
  const [u1, u2, u3] = users;
  const activity = await createTestActivity({ quota: 1 });

  const r1 = await request("/api/registrations", {
    method: "POST",
    body: { activityId: activity.id, userId: u1.id },
  });
  expectEqual(r1.data.status, "registered", "U1正式");

  const r2 = await request("/api/registrations", {
    method: "POST",
    body: { activityId: activity.id, userId: u2.id },
  });
  expectEqual(r2.data.status, "waitlist", "U2候补");

  const r3 = await request("/api/registrations", {
    method: "POST",
    body: { activityId: activity.id, userId: u3.id },
  });
  expectEqual(r3.data.status, "waitlist", "U3候补");

  const checkinReg = await request("/api/checkin", {
    method: "POST",
    body: { activityId: activity.id, userId: u1.id },
  });
  expectTruthy(checkinReg.success, "正式名单U1应能签到");

  const checkinWait2 = await request("/api/checkin", {
    method: "POST",
    body: { activityId: activity.id, userId: u2.id },
  });
  expectTruthy(!checkinWait2.success, "候补U2签到应失败");
  expectContains(
    checkinWait2.message || "",
    "未报名",
    "候补签到失败消息应含'未报名'",
  );

  const checkinWait3 = await request("/api/checkin", {
    method: "POST",
    body: { activityId: activity.id, userId: u3.id },
  });
  expectTruthy(!checkinWait3.success, "候补U3签到应失败");

  const checkinList = (
    await request(`/api/checkin/activity/${activity.id}`)
  ).data as any[];
  const checkedInUsers = checkinList.filter(
    (c) => c.status === "checked_in",
  ).map((c) => c.userId);
  expectEqual(checkedInUsers.length, 1, "签到列表只有1人成功");
  expectEqual(checkedInUsers[0], u1.id, "签到成功的是U1");

  const absentWait = await request("/api/checkin/absent", {
    method: "POST",
    body: { activityId: activity.id, userId: u2.id },
  });
  expectTruthy(!absentWait.success, "候补U2标记缺席也应失败");

  cleanupTestData();
  const finalSnapshot = takeSnapshot();
  assertSnapshotsEqual(globalSnapshot, finalSnapshot, "候补不能签到");
}

async function testCancelRegistrationStatsFallback() {
  const globalSnapshot = takeSnapshot();
  const users = await createTestUsers(4);
  const [u1, u2, u3, u4] = users;

  const activity = await createTestActivity({
    quota: 2,
    serviceHours: 5,
    category: "volunteer_service",
  });

  const beforeReg = (await request("/api/statistics")).data.totalRegistrations;

  await request("/api/registrations", {
    method: "POST",
    body: { activityId: activity.id, userId: u1.id },
  });
  await request("/api/registrations", {
    method: "POST",
    body: { activityId: activity.id, userId: u2.id },
  });
  await request("/api/registrations", {
    method: "POST",
    body: { activityId: activity.id, userId: u3.id },
  });
  await request("/api/registrations", {
    method: "POST",
    body: { activityId: activity.id, userId: u4.id },
  });

  const statsAfter4 = (await request("/api/statistics")).data;
  expectEqual(
    statsAfter4.totalRegistrations,
    beforeReg + 2,
    "4人报名，正式2人(候补不算总报名)",
  );

  const catStats = statsAfter4.byCategory.find(
    (c: any) => c.category === "volunteer_service",
  );
  expectTruthy(catStats, "应有志愿服务分类");

  const regListBefore = (
    await request(`/api/registrations/activity/${activity.id}`)
  ).data as any[];
  const regCountBefore = regListBefore.filter(
    (r) => r.status === "registered",
  ).length;
  const waitCountBefore = regListBefore.filter(
    (r) => r.status === "waitlist",
  ).length;
  expectEqual(regCountBefore, 2, "取消前正式=2");
  expectEqual(waitCountBefore, 2, "取消前候补=2");

  await request("/api/registrations/cancel", {
    method: "POST",
    body: { activityId: activity.id, userId: u1.id },
  });

  const statsAfterCancel1 = (await request("/api/statistics")).data;
  expectEqual(
    statsAfterCancel1.totalRegistrations,
    beforeReg + 2,
    "取消1个+候补转正，正式人数不变（2=2）",
  );

  const regListMid = (await request(
    `/api/registrations/activity/${activity.id}`,
  )).data as any[];
  const regMid = regListMid.filter((r) => r.status === "registered").length;
  const waitMid = regListMid.filter((r) => r.status === "waitlist").length;
  expectEqual(regMid, 2, "取消U1后，候补转正，正式仍为2");
  expectEqual(waitMid, 1, "候补减1变为1");

  await request("/api/checkin", {
    method: "POST",
    body: { activityId: activity.id, userId: u2.id },
  });
  const statsAfterCheckin = (await request("/api/statistics")).data;
  expectTruthy(
    statsAfterCheckin.totalVolunteerHours >
      statsAfterCancel1.totalVolunteerHours,
    "签到后总时长应增加",
  );

  await request("/api/registrations/cancel", {
    method: "POST",
    body: { activityId: activity.id, userId: u2.id },
  });

  const regListAfter2 = (
    await request(`/api/registrations/activity/${activity.id}`)
  ).data as any[];
  const regAfter = regListAfter2.filter((r) => r.status === "registered").length;
  const waitAfter = regListAfter2.filter((r) => r.status === "waitlist").length;
  expectEqual(regAfter, 2, "再取消1个，最后候补转正，正式仍2");
  expectEqual(waitAfter, 0, "候补归零");

  const statsFinal = (await request("/api/statistics")).data;
  expectEqual(
    statsFinal.totalRegistrations,
    beforeReg + 2,
    "最终统计：正式人数应稳定=2",
  );

  await request("/api/registrations/cancel", {
    method: "POST",
    body: { activityId: activity.id, userId: u3.id },
  });

  const statsEmpty = (await request("/api/statistics")).data;
  expectEqual(
    statsEmpty.totalRegistrations,
    beforeReg + 1,
    "无候补时取消，正式数回落1（2→1）",
  );

  const regListEmpty = (
    await request(`/api/registrations/activity/${activity.id}`)
  ).data as any[];
  const regEmpty = regListEmpty.filter((r) => r.status === "registered").length;
  expectEqual(regEmpty, 1, "DB中正式数应为1");

  cleanupTestData();
  const finalSnapshot = takeSnapshot();
  assertSnapshotsEqual(globalSnapshot, finalSnapshot, "取消统计回落");
}

async function testAdminClientSharedData() {
  const globalSnapshot = takeSnapshot();
  const users = await createTestUsers(4);
  const [u1, u2, u3, u4] = users;
  const activity = await createTestActivity({
    quota: 2,
    category: "volunteer_service",
    serviceHours: 2.5,
  });

  await request("/api/registrations", {
    method: "POST",
    body: { activityId: activity.id, userId: u1.id },
  });
  await request("/api/registrations", {
    method: "POST",
    body: { activityId: activity.id, userId: u2.id },
  });
  await request("/api/registrations", {
    method: "POST",
    body: { activityId: activity.id, userId: u3.id },
  });

  const adminList = (await request("/api/activities?clientVisible=false"))
    .data.list as any[];
  const adminAct = adminList.find((a) => a.id === activity.id);
  expectTruthy(adminAct, "管理端列表应包含活动");
  expectEqual(adminAct.registeredCount, 2, "管理端正式数=2");
  expectEqual(adminAct.waitlistCount, 1, "管理端候补数=1");

  const clientList = (await request("/api/activities/client/list")).data as any[];
  const clientAct = clientList.find((a) => a.id === activity.id);
  expectTruthy(clientAct, "用户端列表应包含活动");
  expectEqual(clientAct.registeredCount, 2, "用户端正式数=2（与管理端一致）");
  expectEqual(clientAct.waitlistCount, 1, "用户端候补数=1（与管理端一致）");
  expectEqual(
    clientAct.hasQuota,
    adminAct.hasQuota,
    "前后台 hasQuota 一致",
  );

  await request("/api/registrations/cancel", {
    method: "POST",
    body: { activityId: activity.id, userId: u1.id },
  });

  const adminAfter = (
    await request(`/api/activities/${activity.id}`)
  ).data;
  const clientAfter = (await request("/api/activities/client/list")).data.find(
    (a: any) => a.id === activity.id,
  );

  expectEqual(
    adminAfter.registeredCount,
    clientAfter.registeredCount,
    "取消后，前后台正式数仍一致",
  );
  expectEqual(
    adminAfter.waitlistCount,
    clientAfter.waitlistCount,
    "取消后，前后台候补数仍一致",
  );

  await request("/api/checkin", {
    method: "POST",
    body: { activityId: activity.id, userId: u2.id },
  });
  await request("/api/checkin", {
    method: "POST",
    body: { activityId: activity.id, userId: u3.id },
  });

  const u2Growth = (await request(`/api/growth/${u2.id}`)).data;
  const u3Growth = (await request(`/api/growth/${u3.id}`)).data;
  expectEqual(
    u2Growth.totalCheckins,
    u3Growth.totalCheckins,
    "U2U3签到记录数一致",
  );
  expectEqual(
    u2Growth.totalVolunteerHours,
    u3Growth.totalVolunteerHours,
    "U2U3志愿时长一致",
  );

  const stats = (await request("/api/statistics")).data;
  const top = stats.topVolunteers.filter(
    (t: any) => t.name.startsWith(TEST_PREFIX),
  );
  expectTruthy(top.length >= 2, "统计的top榜应包含至少2名测试用户");

  cleanupTestData();
  const finalSnapshot = takeSnapshot();
  assertSnapshotsEqual(globalSnapshot, finalSnapshot, "前后台数据一致性");
}

async function main() {
  log("党建活动回归测试启动", COLOR_YELLOW);
  log(`测试标识前缀: ${TEST_PREFIX}`, COLOR_YELLOW);
  log("等待后端服务启动...", COLOR_YELLOW);

  try {
    await waitForServer();
  } catch (e: any) {
    log(`✗ ${e.message}`, COLOR_RED);
    process.exit(1);
  }

  log("✓ 后端服务已连接，端口 3001", COLOR_GREEN);

  log("执行预清理（上次中断遗留数据）...", COLOR_YELLOW);
  const beforeCleanup = takeSnapshot();
  cleanupTestData();
  const afterCleanup = takeSnapshot();
  const cleanedCount =
    beforeCleanup.totalActivities -
    afterCleanup.totalActivities +
    (beforeCleanup.totalUsers - afterCleanup.totalUsers);
  if (cleanedCount > 0) {
    log(`⚠ 已清理上次遗留的 ${cleanedCount} 条测试数据`, COLOR_YELLOW);
  } else {
    log("✓ 无遗留数据", COLOR_GREEN);
  }

  await runSuite("一、核心链路全流程测试（管理端→用户→签到→时长→统计）", [
    { name: "1.1 发布→满额→候补→转正→签到→证书→档案→统计刷新", fn: testFullLifecycle },
  ]);

  await runSuite("二、并发与边界场景", [
    { name: "2.1 并发抢最后名额（只有1人正式）", fn: testConcurrentRaceLastSlot },
    { name: "2.2 候补未转正不能签到/标记缺席", fn: testWaitlistCannotCheckin },
    { name: "2.3 取消后统计人数回落（含候补转正/无候补）", fn: testCancelRegistrationStatsFallback },
    { name: "2.4 管理端/用户端共享同一份干净数据", fn: testAdminClientSharedData },
  ]);

  log("\n═══════════════════════════════════════════════", COLOR_YELLOW);
  log(`  测试结果汇总`, COLOR_YELLOW);
  log(`  ✓ 通过: ${passCount}`, COLOR_GREEN);
  if (failCount > 0) {
    log(`  ✗ 失败: ${failCount}`, COLOR_RED);
  } else {
    log(`  ✗ 失败: 0`, COLOR_GREEN);
  }
  log(`  总计: ${passCount + failCount}`, COLOR_YELLOW);
  log("═══════════════════════════════════════════════", COLOR_YELLOW);

  if (failures.length > 0) {
    log("\n失败详情:", COLOR_RED);
    for (const f of failures) {
      log(`  ${f}`, COLOR_RED);
    }
  }

  const finalSnap = takeSnapshot();
  const cleanDiff =
    finalSnap.totalActivities -
    afterCleanup.totalActivities +
    (finalSnap.totalUsers - afterCleanup.totalUsers);
  if (cleanDiff === 0) {
    log("\n✓ 最终校验：所有测试数据已完全清理，数据库干净", COLOR_GREEN);
  } else {
    log(
      `\n⚠ 最终校验：仍有残留差异（活动+用户共${cleanDiff}条），正在强制清理...`,
      COLOR_YELLOW,
    );
    cleanupTestData();
  }

  process.exit(failCount > 0 ? 1 : 0);
}

main().catch((e) => {
  log(`\n✗ 运行时致命错误: ${e?.stack || e?.message || e}`, COLOR_RED);
  try {
    cleanupTestData();
  } catch (_) {}
  process.exit(1);
});
