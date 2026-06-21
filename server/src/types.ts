export type ActivityCategory =
  | "party_activity"
  | "skill_competition"
  | "warm_visit"
  | "volunteer_service";

export type RegistrationStatus = "registered" | "waitlist" | "cancelled";

export type CheckinStatus = "pending" | "checked_in" | "absent";

export type CertificateStatus = "pending" | "approved" | "rejected";

export type AuditStatus = "draft" | "pending" | "approved" | "rejected";

export type AuditAction = "submit" | "approve" | "reject" | "resubmit";

export type AdminRole = "normal_admin" | "party_leader";

export interface User {
  id: number;
  name: string;
  phone: string;
  idCard: string;
  isPartyMember: number;
  avatar?: string;
  createdAt: string;
}

export interface Activity {
  id: number;
  title: string;
  category: ActivityCategory;
  description: string;
  location: string;
  startTime: string;
  endTime: string;
  quota: number;
  targetAudience: string;
  serviceHours?: number;
  status: "upcoming" | "ongoing" | "completed" | "cancelled";
  auditStatus: AuditStatus;
  rejectReason?: string;
  isUrgent: number;
  urgentReason?: string;
  auditNote?: string;
  createdAt: string;
  updatedAt: string;
}

export interface ActivityAuditRecord {
  id: number;
  activityId: number;
  action: AuditAction;
  operatorName: string;
  operatorRole: AdminRole;
  reason?: string;
  note?: string;
  createdAt: string;
}

export interface Registration {
  id: number;
  activityId: number;
  userId: number;
  status: RegistrationStatus;
  waitlistOrder?: number;
  registeredAt: string;
}

export interface CheckinRecord {
  id: number;
  activityId: number;
  userId: number;
  status: CheckinStatus;
  checkinTime?: string;
  serviceHours?: number;
}

export interface ActivityFeedback {
  id: number;
  activityId: number;
  userId: number;
  rating: number;
  content: string;
  createdAt: string;
}

export interface VolunteerCertificate {
  id: number;
  activityId: number;
  userId: number;
  serviceHours: number;
  certificateNo: string;
  status: CertificateStatus;
  generatedAt: string;
  approvedAt?: string;
  approver?: string;
  rejectReason?: string;
}

export interface UserGrowthProfile {
  user: User;
  totalActivities: number;
  totalCheckins: number;
  totalVolunteerHours: number;
  totalCertificates: number;
  byCategory: { category: ActivityCategory; count: number; hours: number }[];
  monthlyParticipation: { month: string; count: number; hours: number }[];
}

export interface Statistics {
  totalActivities: number;
  totalRegistrations: number;
  totalVolunteerHours: number;
  avgParticipation: number;
  byCategory: {
    category: ActivityCategory;
    count: number;
    registrations: number;
  }[];
}
