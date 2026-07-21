export type UserRole = 'patient' | 'ambulance' | 'doctor' | 'hospital' | 'police' | 'volunteer' | 'admin';

export type UserStatus = 'pending' | 'approved' | 'suspended';

export interface UserProfile {
  uid: string;
  email: string;
  name: string;
  role: UserRole;
  status: UserStatus;
  phone: string;
  createdAt: number;
  password?: string;
  username?: string;
  // Role-specific fields
  licenseNumber?: string; // Ambulance, Doctor
  hospitalName?: string; // Hospital
  bedCapacity?: { total: number; available: number; icuAvailable: number }; // Hospital
  vehiclePlate?: string; // Ambulance
  medicalSpecialty?: string; // Doctor
  policeBadge?: string; // Police
  volunteerSkills?: string; // Volunteer
  latitude?: number;
  longitude?: number;
  accuracy?: number;
  lastUpdated?: number;
  isAvailable?: boolean; // Responders availability
}

export type EmergencyCategory = 'Cardiac Arrest' | 'Accident' | 'Stroke' | 'Severe Trauma' | 'Respiratory Distress' | 'General';

export type EmergencyStatus = 
  | 'requested'         // Patient pressed SOS, waiting for driver
  | 'driver_assigned'   // Ambulance driver accepted
  | 'driver_arrived'    // Ambulance arrived at patient location
  | 'hospital_transit'  // Moving to hospital
  | 'completed'         // Patient successfully admitted/resolved
  | 'cancelled';

export interface Emergency {
  id: string;
  patientId: string;
  patientName: string;
  patientPhone: string;
  category: EmergencyCategory;
  description: string;
  status: EmergencyStatus;
  createdAt: number;
  updatedAt: number;
  
  // Coordinates
  patientLat: number;
  patientLng: number;
  patientAddress?: string;
  incidentPhotoUrl?: string;

  // Assigned Responders
  ambulanceId?: string;
  ambulanceName?: string;
  ambulancePhone?: string;
  ambulanceLat?: number;
  ambulanceLng?: number;

  doctorId?: string;
  doctorName?: string;

  hospitalId?: string;
  hospitalName?: string;

  volunteerId?: string;
  volunteerName?: string;

  policeId?: string;
  policeName?: string;
  
  eta?: string; // Estimated time of arrival (e.g., "8 mins")
  distance?: string; // Distance (e.g., "3.4 km")
  
  // Post-case info
  rating?: number;
  feedback?: string;
}

export interface ChatMessage {
  id: string;
  emergencyId: string;
  senderId: string;
  senderName: string;
  senderRole: UserRole;
  message: string;
  timestamp: number;
  attachmentUrl?: string;
  attachmentType?: 'image' | 'document';
  readBy: string[]; // List of user IDs who read the message
}

export interface AppNotification {
  id: string;
  userId: string; // Target user (or 'all' for broadcast)
  title: string;
  body: string;
  type: 'emergency' | 'system' | 'status_update' | 'chat';
  timestamp: number;
  read: boolean;
  emergencyId?: string;
}

export interface AuditLog {
  id: string;
  timestamp: number;
  userId: string;
  userName: string;
  userRole: UserRole;
  action: string;
  details: string;
  type: 'security' | 'auth' | 'admin_action' | 'system';
}

export interface SystemSettings {
  simulatedMuted: boolean;
  autoApproveUsers: boolean;
  radiusKm: number;
  allowManualConfig: boolean;
}
