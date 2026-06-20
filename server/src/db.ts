import Database from "better-sqlite3";
import path from "path";
import fs from "fs";

const dataDir = path.join(__dirname, "..", "data");
if (!fs.existsSync(dataDir)) {
  fs.mkdirSync(dataDir, { recursive: true });
}

const dbPath = path.join(dataDir, "ruijing.db");
const db = new Database(dbPath) as any;

db.pragma("journal_mode = WAL");
db.pragma("foreign_keys = ON");

db.exec(`
  CREATE TABLE IF NOT EXISTS users (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT NOT NULL,
    phone TEXT UNIQUE NOT NULL,
    idCard TEXT,
    isPartyMember INTEGER DEFAULT 0,
    avatar TEXT,
    createdAt DATETIME DEFAULT CURRENT_TIMESTAMP
  );

  CREATE TABLE IF NOT EXISTS activities (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    title TEXT NOT NULL,
    category TEXT NOT NULL,
    description TEXT,
    location TEXT,
    startTime DATETIME NOT NULL,
    endTime DATETIME NOT NULL,
    quota INTEGER DEFAULT 20,
    targetAudience TEXT,
    serviceHours REAL DEFAULT 0,
    status TEXT DEFAULT 'upcoming',
    createdAt DATETIME DEFAULT CURRENT_TIMESTAMP,
    updatedAt DATETIME DEFAULT CURRENT_TIMESTAMP
  );

  CREATE TABLE IF NOT EXISTS registrations (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    activityId INTEGER NOT NULL,
    userId INTEGER NOT NULL,
    status TEXT DEFAULT 'registered',
    waitlistOrder INTEGER,
    registeredAt DATETIME DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (activityId) REFERENCES activities(id) ON DELETE CASCADE,
    FOREIGN KEY (userId) REFERENCES users(id) ON DELETE CASCADE,
    UNIQUE(activityId, userId)
  );

  CREATE TABLE IF NOT EXISTS checkin_records (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    activityId INTEGER NOT NULL,
    userId INTEGER NOT NULL,
    status TEXT DEFAULT 'pending',
    checkinTime DATETIME,
    serviceHours REAL DEFAULT 0,
    FOREIGN KEY (activityId) REFERENCES activities(id) ON DELETE CASCADE,
    FOREIGN KEY (userId) REFERENCES users(id) ON DELETE CASCADE,
    UNIQUE(activityId, userId)
  );

  CREATE TABLE IF NOT EXISTS activity_feedback (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    activityId INTEGER NOT NULL,
    userId INTEGER NOT NULL,
    rating INTEGER NOT NULL,
    content TEXT,
    createdAt DATETIME DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (activityId) REFERENCES activities(id) ON DELETE CASCADE,
    FOREIGN KEY (userId) REFERENCES users(id) ON DELETE CASCADE,
    UNIQUE(activityId, userId)
  );

  CREATE TABLE IF NOT EXISTS volunteer_certificates (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    activityId INTEGER NOT NULL,
    userId INTEGER NOT NULL,
    serviceHours REAL NOT NULL,
    certificateNo TEXT UNIQUE NOT NULL,
    status TEXT DEFAULT 'pending',
    generatedAt DATETIME DEFAULT CURRENT_TIMESTAMP,
    approvedAt DATETIME,
    approver TEXT,
    rejectReason TEXT,
    FOREIGN KEY (activityId) REFERENCES activities(id) ON DELETE CASCADE,
    FOREIGN KEY (userId) REFERENCES users(id) ON DELETE CASCADE,
    UNIQUE(activityId, userId)
  );

  CREATE INDEX IF NOT EXISTS idx_activities_category ON activities(category);
  CREATE INDEX IF NOT EXISTS idx_activities_status ON activities(status);
  CREATE INDEX IF NOT EXISTS idx_registrations_activity ON registrations(activityId);
  CREATE INDEX IF NOT EXISTS idx_registrations_user ON registrations(userId);
  CREATE INDEX IF NOT EXISTS idx_checkin_activity ON checkin_records(activityId);
  CREATE INDEX IF NOT EXISTS idx_checkin_user ON checkin_records(userId);
  CREATE INDEX IF NOT EXISTS idx_feedback_activity ON activity_feedback(activityId);
  CREATE INDEX IF NOT EXISTS idx_feedback_user ON activity_feedback(userId);
  CREATE INDEX IF NOT EXISTS idx_certificate_activity ON volunteer_certificates(activityId);
  CREATE INDEX IF NOT EXISTS idx_certificate_user ON volunteer_certificates(userId);
  CREATE INDEX IF NOT EXISTS idx_certificate_status ON volunteer_certificates(status);
`);

export default db;
