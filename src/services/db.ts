import { initializeApp, getApps, getApp } from 'firebase/app';
import { 
  getAuth, 
  signInWithEmailAndPassword, 
  createUserWithEmailAndPassword, 
  signOut, 
  onAuthStateChanged,
  User as FirebaseUser
} from 'firebase/auth';
import { 
  getFirestore, 
  initializeFirestore,
  collection, 
  doc, 
  setDoc, 
  updateDoc, 
  onSnapshot, 
  query, 
  where, 
  orderBy, 
  addDoc, 
  getDoc,
  serverTimestamp,
  getDocs
} from 'firebase/firestore';
import { getStorage, ref, uploadBytes, getDownloadURL } from 'firebase/storage';
import { 
  UserProfile, 
  Emergency, 
  ChatMessage, 
  AppNotification, 
  AuditLog, 
  SystemSettings,
  UserRole,
  EmergencyStatus,
  EmergencyCategory
} from '../types';

// Event emitter helper for Simulation Pub/Sub
type Listener = (data: any) => void;
class EventEmitter {
  private events: { [key: string]: Listener[] } = {};
  
  on(event: string, listener: Listener) {
    if (!this.events[event]) this.events[event] = [];
    this.events[event].push(listener);
    return () => this.off(event, listener);
  }
  
  off(event: string, listener: Listener) {
    if (!this.events[event]) return;
    this.events[event] = this.events[event].filter(l => l !== listener);
  }
  
  emit(event: string, data: any) {
    if (!this.events[event]) return;
    this.events[event].forEach(listener => listener(data));
  }
}

const simEmitter = new EventEmitter();

// --- INITIAL SIMULATED RESPOONDERS SEED DATA ---
export const SEED_USERS: UserProfile[] = [
  {
    uid: 'sim-admin',
    email: 'masteradmin@lifelink.org',
    username: 'masteradmin',
    password: '123',
    name: 'Master Admin',
    role: 'admin',
    status: 'approved',
    phone: '+91 98765 43210',
    createdAt: Date.now() - 10000000,
  },
  {
    uid: 'sim-amb-1',
    email: 'driver1@lifelink.org',
    username: 'driver1',
    password: '123',
    name: 'Rajesh Kumar',
    role: 'ambulance',
    status: 'approved',
    phone: '+91 91111 22222',
    createdAt: Date.now() - 5000000,
    vehiclePlate: 'GJ-05-EQ-4523',
    licenseNumber: 'GJ-45234241',
    isAvailable: true,
    latitude: 21.1720,
    longitude: 72.8350, // Near Surat center
  },
  {
    uid: 'sim-amb-2',
    email: 'driver2@lifelink.org',
    username: 'driver2',
    password: '123',
    name: 'Suresh Patel',
    role: 'ambulance',
    status: 'pending', // Pending Admin approval
    phone: '+91 91111 33333',
    createdAt: Date.now() - 2000000,
    vehiclePlate: 'GJ-05-AB-1234',
    licenseNumber: 'GJ-45325324',
    isAvailable: false,
    latitude: 21.1800,
    longitude: 72.8400,
  },
  {
    uid: 'sim-doc-1',
    email: 'dr.anil@lifelink.org',
    username: 'dr.anil',
    password: '123',
    name: 'Dr. Anil Mehta',
    role: 'doctor',
    status: 'approved',
    phone: '+91 92222 33333',
    createdAt: Date.now() - 6000000,
    licenseNumber: 'MCI-88452',
    medicalSpecialty: 'Cardiologist',
    isAvailable: true,
    latitude: 21.1650,
    longitude: 72.8250,
  },
  {
    uid: 'sim-hosp-1',
    email: 'metro@lifelink.org',
    username: 'metro',
    password: '123',
    name: 'Surat Metro Lifeline Hospital',
    role: 'hospital',
    status: 'approved',
    phone: '+91 93333 44444',
    createdAt: Date.now() - 9000000,
    hospitalName: 'Surat Metro Lifeline Hospital',
    bedCapacity: { total: 120, available: 18, icuAvailable: 4 },
    latitude: 21.1600,
    longitude: 72.8100,
  },
  {
    uid: 'sim-police-1',
    email: 'traffic.control@lifelink.org',
    username: 'traffic',
    password: '123',
    name: 'Surat Traffic Div 4',
    role: 'police',
    status: 'approved',
    phone: '+91 94444 55555',
    createdAt: Date.now() - 4000000,
    policeBadge: 'POL-9923',
    latitude: 21.1550,
    longitude: 72.8300,
  },
  {
    uid: 'sim-vol-1',
    email: 'priya@lifelink.org',
    username: 'priya',
    password: '123',
    name: 'Priya Sharma',
    role: 'volunteer',
    status: 'approved',
    phone: '+91 95555 66666',
    createdAt: Date.now() - 3000000,
    volunteerSkills: 'First Aid certified, CPR',
    isAvailable: true,
    latitude: 21.1750,
    longitude: 72.8280,
  }
];

// Seed initial system statistics
const SEED_ANALYTICS = {
  dailyRequests: [
    { name: 'Mon', count: 12, resolved: 11 },
    { name: 'Tue', count: 18, resolved: 18 },
    { name: 'Wed', count: 15, resolved: 14 },
    { name: 'Thu', count: 24, resolved: 22 },
    { name: 'Fri', count: 30, resolved: 29 },
    { name: 'Sat', count: 22, resolved: 22 },
    { name: 'Sun', count: 14, resolved: 14 },
  ],
  categories: [
    { name: 'Cardiac Arrest', value: 35, color: '#EF4444' },
    { name: 'Accident', value: 45, color: '#F59E0B' },
    { name: 'Stroke', value: 15, color: '#3B82F6' },
    { name: 'Severe Trauma', value: 20, color: '#8B5CF6' },
    { name: 'Respiratory Distress', value: 25, color: '#10B981' },
    { name: 'General', value: 10, color: '#6B7280' },
  ],
  responseTimes: [
    { hour: '00:00', avgMins: 8.5 },
    { hour: '04:00', avgMins: 6.2 },
    { hour: '08:00', avgMins: 14.1 },
    { hour: '12:00', avgMins: 11.8 },
    { hour: '16:00', avgMins: 13.5 },
    { hour: '20:00', avgMins: 9.4 },
  ]
};

// Class that handles Local Database Engine
class SimulationDatabase {
  private users: Map<string, UserProfile> = new Map();
  private emergencies: Map<string, Emergency> = new Map();
  private messages: Map<string, ChatMessage[]> = new Map();
  private notifications: Map<string, AppNotification[]> = new Map();
  private auditLogs: AuditLog[] = [];
  private settings: SystemSettings = {
    simulatedMuted: false,
    autoApproveUsers: false,
    radiusKm: 10,
    allowManualConfig: true
  };
  private activeSimInterval: any = null;

  constructor() {
    this.loadFromStorage();
    if (this.users.size === 0) {
      this.seedInitialData();
    } else {
      // Ensure masteradmin and default password profiles are populated or updated
      SEED_USERS.forEach(user => {
        if (!this.users.has(user.uid)) {
          this.users.set(user.uid, user);
        } else {
          const existing = this.users.get(user.uid)!;
          if (!existing.password) {
            existing.password = user.password;
          }
          if (!existing.username) {
            existing.username = user.username;
          }
          if (user.uid === 'sim-admin') {
            existing.email = user.email;
            existing.username = user.username;
            existing.password = user.password;
          }
        }
      });
      this.saveToStorage();
    }
  }

  private loadFromStorage() {
    try {
      const u = localStorage.getItem('ll_sim_users');
      const e = localStorage.getItem('ll_sim_emergencies');
      const m = localStorage.getItem('ll_sim_messages');
      const n = localStorage.getItem('ll_sim_notifications');
      const l = localStorage.getItem('ll_sim_audit_logs');
      const s = localStorage.getItem('ll_sim_settings');

      if (u) JSON.parse(u).forEach((item: any) => this.users.set(item.uid, item));
      if (e) JSON.parse(e).forEach((item: any) => this.emergencies.set(item.id, item));
      if (m) {
        const parsed = JSON.parse(m);
        Object.keys(parsed).forEach(k => this.messages.set(k, parsed[k]));
      }
      if (n) {
        const parsed = JSON.parse(n);
        Object.keys(parsed).forEach(k => this.notifications.set(k, parsed[k]));
      }
      if (l) this.auditLogs = JSON.parse(l);
      if (s) this.settings = JSON.parse(s);
    } catch (err) {
      console.error("Failed to load local simulation database, resetting", err);
    }
  }

  private saveToStorage() {
    localStorage.setItem('ll_sim_users', JSON.stringify(Array.from(this.users.values())));
    localStorage.setItem('ll_sim_emergencies', JSON.stringify(Array.from(this.emergencies.values())));
    
    const msgObj: any = {};
    this.messages.forEach((v, k) => msgObj[k] = v);
    localStorage.setItem('ll_sim_messages', JSON.stringify(msgObj));

    const notifObj: any = {};
    this.notifications.forEach((v, k) => notifObj[k] = v);
    localStorage.setItem('ll_sim_notifications', JSON.stringify(notifObj));

    localStorage.setItem('ll_sim_audit_logs', JSON.stringify(this.auditLogs));
    localStorage.setItem('ll_sim_settings', JSON.stringify(this.settings));
  }

  private seedInitialData() {
    SEED_USERS.forEach(user => this.users.set(user.uid, user));
    
    // Add default welcome audit logs
    this.auditLogs.push({
      id: 'log-1',
      timestamp: Date.now() - 3600000,
      userId: 'system',
      userName: 'LifeLink Core',
      userRole: 'admin',
      action: 'SYSTEM_STARTUP',
      details: 'LifeLink Local Simulation Engine booted up.',
      type: 'system'
    });

    this.saveToStorage();
  }

  getUsersList() {
    return Array.from(this.users.values());
  }

  getUser(uid: string): UserProfile | null {
    return this.users.get(uid) || null;
  }

  saveUser(user: UserProfile) {
    this.users.set(user.uid, user);
    this.saveToStorage();
    simEmitter.emit('users_update', Array.from(this.users.values()));
    simEmitter.emit(`user_${user.uid}`, user);
    
    this.addAuditLog({
      userId: user.uid,
      userName: user.name,
      userRole: user.role,
      action: 'PROFILE_UPDATED',
      details: `User profile updated or registered. Status: ${user.status}`,
      type: 'auth'
    });
  }

  updateUserStatus(uid: string, status: 'approved' | 'pending' | 'suspended', adminName: string) {
    const user = this.users.get(uid);
    if (user) {
      user.status = status;
      this.users.set(uid, user);
      this.saveToStorage();
      simEmitter.emit('users_update', Array.from(this.users.values()));
      simEmitter.emit(`user_${uid}`, user);

      // Create notification
      this.addNotification({
        userId: uid,
        title: status === 'approved' ? 'Account Approved! 🎉' : `Account ${status}`,
        body: status === 'approved' 
          ? 'Congratulations, your LifeLink responder profile has been approved by Nitin Sharma.' 
          : `Your LifeLink account has been set to ${status}. Contact admin for details.`,
        type: 'status_update'
      });

      this.addAuditLog({
        userId: 'sim-admin',
        userName: adminName,
        userRole: 'admin',
        action: 'USER_MODERATION',
        details: `Approved/Suspended user ${user.name} (${user.role}) to ${status}`,
        type: 'admin_action'
      });
    }
  }

  getEmergencies() {
    return Array.from(this.emergencies.values()).sort((a, b) => b.createdAt - a.createdAt);
  }

  getEmergency(id: string) {
    return this.emergencies.get(id) || null;
  }

  createEmergency(emergency: Emergency) {
    this.emergencies.set(emergency.id, emergency);
    this.saveToStorage();
    simEmitter.emit('emergencies_update', this.getEmergencies());
    simEmitter.emit(`emergency_${emergency.id}`, emergency);

    // Audit and notify admins
    this.addAuditLog({
      userId: emergency.patientId,
      userName: emergency.patientName,
      userRole: 'patient',
      action: 'SOS_TRIGGERED',
      details: `SOS Triggered! Category: ${emergency.category}. Location: ${emergency.patientLat}, ${emergency.patientLng}`,
      type: 'security'
    });

    // Alert admins
    this.addNotification({
      userId: 'sim-admin',
      title: `🚨 Emergency: ${emergency.category}`,
      body: `New SOS from ${emergency.patientName} (${emergency.patientPhone})`,
      type: 'emergency',
      emergencyId: emergency.id
    });

    // Notify nearby responders
    this.users.forEach(u => {
      if (u.role !== 'patient' && u.role !== 'admin' && u.status === 'approved' && u.isAvailable) {
        this.addNotification({
          userId: u.uid,
          title: `🚨 NEARBY SOS: ${emergency.category}`,
          body: `Help needed near your location! Touch to accept and view patient details.`,
          type: 'emergency',
          emergencyId: emergency.id
        });
      }
    });

    // Trigger simulation response if enabled
    this.triggerSimulatedResponderWorkflow(emergency.id);
  }

  updateEmergency(id: string, updates: Partial<Emergency>) {
    const existing = this.emergencies.get(id);
    if (existing) {
      const updated = { ...existing, ...updates, updatedAt: Date.now() };
      this.emergencies.set(id, updated);
      this.saveToStorage();
      simEmitter.emit('emergencies_update', this.getEmergencies());
      simEmitter.emit(`emergency_${id}`, updated);

      // Create notification for patient about update
      this.addNotification({
        userId: updated.patientId,
        title: `Emergency Update: ${this.getReadableStatus(updated.status)}`,
        body: this.getStatusNotificationBody(updated),
        type: 'status_update',
        emergencyId: id
      });

      this.addAuditLog({
        userId: 'system',
        userName: 'LifeLink Router',
        userRole: 'admin',
        action: 'EMERGENCY_UPDATED',
        details: `Emergency ${id} status updated to: ${updated.status}`,
        type: 'system'
      });
    }
  }

  private getReadableStatus(status: EmergencyStatus) {
    switch (status) {
      case 'requested': return 'Waiting for Dispatch';
      case 'driver_assigned': return 'Ambulance Dispatched';
      case 'driver_arrived': return 'Ambulance Arrived';
      case 'hospital_transit': return 'Transit to Hospital';
      case 'completed': return 'Resolved';
      case 'cancelled': return 'Cancelled';
    }
  }

  private getStatusNotificationBody(em: Emergency) {
    switch (em.status) {
      case 'driver_assigned': return `Ambulance ${em.ambulanceName} is on the way. ETA: ${em.eta || 'Calculating...'}`;
      case 'driver_arrived': return 'Your emergency team has arrived!';
      case 'hospital_transit': return `Heading to ${em.hospitalName || 'nearest hospital'} with medical priority.`;
      case 'completed': return 'Emergency successfully completed and resolved.';
      default: return 'Status has changed.';
    }
  }

  getMessages(emergencyId: string): ChatMessage[] {
    return this.messages.get(emergencyId) || [];
  }

  addMessage(msg: ChatMessage) {
    const arr = this.messages.get(msg.emergencyId) || [];
    arr.push(msg);
    this.messages.set(msg.emergencyId, arr);
    this.saveToStorage();
    simEmitter.emit(`messages_${msg.emergencyId}`, arr);

    // Create notifications for other active actors in emergency
    const em = this.emergencies.get(msg.emergencyId);
    if (em) {
      const targets = [em.patientId, em.ambulanceId, em.hospitalId, em.doctorId, em.volunteerId].filter(
        uid => uid && uid !== msg.senderId
      ) as string[];

      targets.forEach(tid => {
        this.addNotification({
          userId: tid,
          title: `💬 New Message from ${msg.senderName}`,
          body: msg.message,
          type: 'chat',
          emergencyId: em.id
        });
      });
    }
  }

  getNotifications(userId: string): AppNotification[] {
    return this.notifications.get(userId) || [];
  }

  addNotification(notif: Omit<AppNotification, 'id' | 'timestamp' | 'read'>) {
    const id = 'notif-' + Math.random().toString(36).substr(2, 9);
    const n: AppNotification = {
      ...notif,
      id,
      timestamp: Date.now(),
      read: false
    };

    // Store in targets
    const uids = notif.userId === 'all' ? Array.from(this.users.keys()) : [notif.userId];
    
    uids.forEach(uid => {
      const arr = this.notifications.get(uid) || [];
      arr.unshift(n); // Latest first
      this.notifications.set(uid, arr);
      simEmitter.emit(`notifications_${uid}`, arr);
    });

    this.saveToStorage();
  }

  markNotificationsRead(userId: string) {
    const arr = this.notifications.get(userId) || [];
    const updated = arr.map(n => ({ ...n, read: true }));
    this.notifications.set(userId, updated);
    this.saveToStorage();
    simEmitter.emit(`notifications_${userId}`, updated);
  }

  getAuditLogs() {
    return [...this.auditLogs].sort((a, b) => b.timestamp - a.timestamp);
  }

  addAuditLog(log: Omit<AuditLog, 'id' | 'timestamp'>) {
    const audit: AuditLog = {
      ...log,
      id: 'log-' + Math.random().toString(36).substr(2, 9),
      timestamp: Date.now()
    };
    this.auditLogs.unshift(audit);
    if (this.auditLogs.length > 500) {
      this.auditLogs.pop(); // Keep limit
    }
    this.saveToStorage();
    simEmitter.emit('audit_logs_update', this.getAuditLogs());
  }

  getSettings() {
    return this.settings;
  }

  updateSettings(settings: Partial<SystemSettings>) {
    this.settings = { ...this.settings, ...settings };
    this.saveToStorage();
    simEmitter.emit('settings_update', this.settings);
  }

  // --- AUTOMATIC RESPOONDERS SIMULATOR (UBER EXPERIENCE) ---
  private triggerSimulatedResponderWorkflow(emId: string) {
    if (this.settings.simulatedMuted) return;

    // Simulate ambulance dispatcher picking up emergency after 3 seconds
    setTimeout(() => {
      const em = this.emergencies.get(emId);
      if (!em || em.status !== 'requested') return;

      // Select Mumbai simulated ambulance
      const amb = this.users.get('sim-amb-1');
      if (!amb || !amb.isAvailable) return;

      // Assign ambulance
      this.updateEmergency(emId, {
        status: 'driver_assigned',
        ambulanceId: amb.uid,
        ambulanceName: amb.name,
        ambulancePhone: amb.phone,
        ambulanceLat: amb.latitude || 21.1720,
        ambulanceLng: amb.longitude || 72.8350,
        eta: '5 mins',
        distance: '1.8 km'
      });

      // Notify hospital to prepare
      const hosp = this.users.get('sim-hosp-1');
      if (hosp) {
        this.updateEmergency(emId, {
          hospitalId: hosp.uid,
          hospitalName: hosp.name
        });
        
        this.addNotification({
          userId: hosp.uid,
          title: '🏥 Incoming Patient Alert',
          body: `Ambulance assigned for ${em.patientName} (${em.category}). Readying ICU/Beds.`,
          type: 'emergency',
          emergencyId: emId
        });
      }

      // Police green corridor activation
      const pol = this.users.get('sim-police-1');
      if (pol) {
        this.updateEmergency(emId, {
          policeId: pol.uid,
          policeName: pol.name
        });

        this.addNotification({
          userId: pol.uid,
          title: '🟢 Traffic Clearance Request',
          body: `Ambulance dispatched. Require Green Corridor on Link Road.`,
          type: 'emergency',
          emergencyId: emId
        });
      }

      // Volunteer assistance
      const vol = this.users.get('sim-vol-1');
      if (vol) {
        this.updateEmergency(emId, {
          volunteerId: vol.uid,
          volunteerName: vol.name
        });
      }

      // Doctor assistance
      const doc = this.users.get('sim-doc-1');
      if (doc) {
        this.updateEmergency(emId, {
          doctorId: doc.uid,
          doctorName: doc.name
        });
      }

      // Send initial dispatch chat message
      this.addMessage({
        id: 'msg-dispatch',
        emergencyId: emId,
        senderId: amb.uid,
        senderName: amb.name,
        senderRole: 'ambulance',
        message: "Hello, this is Rajesh. I'm rushing towards your location in vehicle MH-12-EQ-4523. Please stay calm and keep your phone free.",
        timestamp: Date.now(),
        readBy: []
      });

      // Begin driving simulation towards patient
      this.simulateAmbulanceDrivingToPatient(emId);

    }, 3000);
  }

  private simulateAmbulanceDrivingToPatient(emId: string) {
    let steps = 0;
    const maxSteps = 5;

    const interval = setInterval(() => {
      const em = this.emergencies.get(emId);
      if (!em || em.status === 'completed' || em.status === 'cancelled') {
        clearInterval(interval);
        return;
      }

      const ambLat = em.ambulanceLat || 21.1720;
      const ambLng = em.ambulanceLng || 72.8350;
      const patLat = em.patientLat;
      const patLng = em.patientLng;

      // Linearly interpolate coordinates
      steps++;
      const fraction = steps / maxSteps;
      const nextLat = ambLat + (patLat - ambLat) * fraction;
      const nextLng = ambLng + (patLng - ambLng) * fraction;

      const updatedDistance = ((1.8 * (maxSteps - steps)) / maxSteps).toFixed(1) + ' km';
      const updatedEta = Math.max(0, 5 - steps) + ' mins';

      if (steps < maxSteps) {
        this.updateEmergency(emId, {
          ambulanceLat: nextLat,
          ambulanceLng: nextLng,
          distance: updatedDistance,
          eta: updatedEta
        });
      } else {
        // Arrived at Patient
        clearInterval(interval);
        this.updateEmergency(emId, {
          status: 'driver_arrived',
          ambulanceLat: patLat,
          ambulanceLng: patLng,
          distance: '0 km',
          eta: 'Arrived'
        });

        // Chat notification from driver
        this.addMessage({
          id: 'msg-arrived',
          emergencyId: emId,
          senderId: em.ambulanceId || 'sim-amb-1',
          senderName: em.ambulanceName || 'Rajesh Kumar',
          senderRole: 'ambulance',
          message: "I have arrived at your location. Coming in with first aid stretcher now.",
          timestamp: Date.now(),
          readBy: []
        });

        // Simulate boarding patient and proceeding to hospital
        setTimeout(() => {
          this.updateEmergency(emId, {
            status: 'hospital_transit',
            eta: '4 mins',
            distance: '1.5 km'
          });

          this.simulateTransitToHospital(emId);
        }, 5000);
      }

    }, 4000);
  }

  private simulateTransitToHospital(emId: string) {
    let steps = 0;
    const maxSteps = 4;
    const hospLat = 21.1600; // Surat Metro Lifeline Hospital lat
    const hospLng = 72.8100; // Surat Metro Lifeline Hospital lng

    const interval = setInterval(() => {
      const em = this.emergencies.get(emId);
      if (!em || em.status !== 'hospital_transit') {
        clearInterval(interval);
        return;
      }

      const patLat = em.patientLat;
      const patLng = em.patientLng;

      steps++;
      const fraction = steps / maxSteps;
      const nextLat = patLat + (hospLat - patLat) * fraction;
      const nextLng = patLng + (hospLng - patLng) * fraction;

      const updatedDistance = ((1.5 * (maxSteps - steps)) / maxSteps).toFixed(1) + ' km';
      const updatedEta = Math.max(0, 4 - steps) + ' mins';

      if (steps < maxSteps) {
        this.updateEmergency(emId, {
          ambulanceLat: nextLat,
          ambulanceLng: nextLng,
          distance: updatedDistance,
          eta: updatedEta
        });
      } else {
        // Arrived at Hospital
        clearInterval(interval);
        this.updateEmergency(emId, {
          status: 'completed',
          ambulanceLat: hospLat,
          ambulanceLng: hospLng,
          distance: '0 km',
          eta: 'Resolved'
        });

        // Record resolved audit
        this.addAuditLog({
          userId: em.ambulanceId || 'sim-amb-1',
          userName: em.ambulanceName || 'Rajesh Kumar',
          userRole: 'ambulance',
          action: 'PATIENT_ADMITTED',
          details: `Patient ${em.patientName} safely transferred to Metro Lifeline Hospital and SOS resolved.`,
          type: 'security'
        });

        // Complete notifications
        this.addNotification({
          userId: em.patientId,
          title: '🏁 Emergency Resolved',
          body: 'Your medical transit is successfully complete. Thank you for using LifeLink! Please leave feedback.',
          type: 'status_update',
          emergencyId: emId
        });
      }

    }, 4000);
  }
}

export const simDb = new SimulationDatabase();

const DEFAULT_FIREBASE_CONFIG = {
  apiKey: "AIzaSyDuHCVSdjvS8Sb2xGUUcWSsHC1uxF_LZl0",
  authDomain: "gen-lang-client-0531128028.firebaseapp.com",
  projectId: "gen-lang-client-0531128028",
  storageBucket: "gen-lang-client-0531128028.firebasestorage.app",
  messagingSenderId: "1044856556168",
  appId: "1:1044856556168:web:9fd75d47cd66840dd66d3d",
  firestoreDatabaseId: "ai-studio-lifelinkemergenc-1c8b044f-cacf-4ff2-822a-a691d9aa4ebc"
};

// --- UNIFIED DATABASE & AUTH ENGINE CLASS ---
class DatabaseService {
  private isFirebaseMode: boolean = false;
  private authInstance: any = null;
  private dbInstance: any = null;
  private storageInstance: any = null;

  constructor() {
    this.checkConfigAndInitialize();
  }

  private checkConfigAndInitialize() {
    let config = null;
    const configStr = localStorage.getItem('ll_firebase_config');
    if (configStr) {
      try {
        config = JSON.parse(configStr);
      } catch (err) {
        console.error("Failed to parse saved config, falling back to default", err);
      }
    }
    
    if (!config) {
      config = DEFAULT_FIREBASE_CONFIG;
    }

    if (config && config.apiKey && config.projectId) {
      try {
        // Initialize Firebase
        const app = getApps().length === 0 ? initializeApp(config) : getApp();
        this.authInstance = getAuth(app);
        try {
          const firestoreSettings = {
            experimentalForceLongPolling: true,
          };
          if (config.firestoreDatabaseId) {
            this.dbInstance = initializeFirestore(app, firestoreSettings, config.firestoreDatabaseId);
          } else {
            this.dbInstance = initializeFirestore(app, firestoreSettings);
          }
        } catch (dbErr) {
          try {
            this.dbInstance = getFirestore(app);
          } catch (fallbackErr) {
            console.error("Critical Firestore init failure:", fallbackErr);
          }
        }
        try {
          this.storageInstance = getStorage(app);
        } catch (storageErr) {
          this.storageInstance = getStorage(app);
        }
        this.isFirebaseMode = true;
        console.log("LifeLink: Successfully connected and initialized with default/stored Firebase Config!");
        
        // Auto-seed Firestore users if the database is empty
        this.seedFirebaseUsersIfEmpty();
      } catch (err) {
        console.error("Failed to initialize Firebase, falling back to local simulation mode", err);
        this.isFirebaseMode = false;
      }
    } else {
      this.isFirebaseMode = false;
    }
  }

  async seedFirebaseUsersIfEmpty() {
    if (!this.isFirebaseMode || !this.dbInstance) return;
    try {
      const snap = await getDocs(collection(this.dbInstance, 'users'));
      if (snap.empty) {
        console.log("LifeLink: Seeding initial users into empty Firestore database...");
        for (const user of SEED_USERS) {
          await setDoc(doc(this.dbInstance, 'users', user.uid), user);
        }
        console.log("LifeLink: Seeding completed successfully!");
      }
    } catch (err) {
      console.warn("LifeLink: Failed to auto-seed Firestore users (this is normal if rules are tight or no auth exists yet)", err);
    }
  }

  isRealFirebase() {
    return this.isFirebaseMode;
  }

  setFirebaseConfig(config: any): boolean {
    if (!config || !config.apiKey || !config.projectId) {
      localStorage.removeItem('ll_firebase_config');
      this.isFirebaseMode = false;
      this.authInstance = null;
      this.dbInstance = null;
      this.storageInstance = null;
      return false;
    }

    try {
      localStorage.setItem('ll_firebase_config', JSON.stringify(config));
      this.checkConfigAndInitialize();
      return this.isFirebaseMode;
    } catch (err) {
      console.error(err);
      return false;
    }
  }

  clearFirebaseConfig() {
    localStorage.removeItem('ll_firebase_config');
    this.isFirebaseMode = false;
    this.authInstance = null;
    this.dbInstance = null;
    this.storageInstance = null;
    window.location.reload();
  }

  // Auth Operations
  async register(email: string, pass: string, profile: Omit<UserProfile, 'uid' | 'createdAt'>): Promise<UserProfile> {
    const defaultStatus = profile.role === 'patient' ? 'approved' : 'pending';
    
    if (this.isFirebaseMode && this.dbInstance) {
      try {
        let uid = 'fb-custom-' + Math.random().toString(36).substr(2, 9);
        if (this.authInstance) {
          try {
            const cred = await createUserWithEmailAndPassword(this.authInstance, email, pass);
            uid = cred.user.uid;
          } catch (authErr: any) {
            console.warn("Firebase Auth registration failed or provider not enabled. Creating profile directly in Firestore.", authErr);
            // Fallback to custom UID if Email/Password provider is not enabled in Firebase Console
          }
        }
        
        const userProfile: UserProfile = {
          ...profile,
          uid,
          status: defaultStatus,
          createdAt: Date.now(),
          password: pass,
          username: email.split('@')[0],
          email: email
        };
        
        await setDoc(doc(this.dbInstance, 'users', uid), userProfile);
        
        // Save to localStorage to auto-login on reload
        localStorage.setItem('ll_firebase_custom_uid', uid);
        localStorage.setItem('ll_sim_current_uid', uid);
        simEmitter.emit('auth_state_changed', userProfile);
        
        return userProfile;
      } catch (err: any) {
        throw new Error(err.message || 'Firebase Registration Error');
      }
    } else {
      // Simulation Registration
      const uid = 'sim-user-' + Math.random().toString(36).substr(2, 9);
      const userProfile: UserProfile = {
        ...profile,
        uid,
        status: defaultStatus,
        createdAt: Date.now(),
        password: pass,
        username: email.split('@')[0],
        email: email
      };
      
      // Save user to simulated DB
      simDb.saveUser(userProfile);
      
      // Mock log in locally
      localStorage.setItem('ll_sim_current_uid', uid);
      simEmitter.emit('auth_state_changed', userProfile);
      return userProfile;
    }
  }

  async login(emailOrUsername: string, pass: string): Promise<UserProfile> {
    if (this.isFirebaseMode && this.dbInstance) {
      try {
        const usersSnap = await getDocs(collection(this.dbInstance, 'users'));
        let match: UserProfile | null = null;
        usersSnap.forEach(d => {
          const u = d.data() as UserProfile;
          if (
            (u.email && u.email.toLowerCase() === emailOrUsername.toLowerCase()) ||
            (u.username && u.username.toLowerCase() === emailOrUsername.toLowerCase())
          ) {
            match = u;
          }
        });

        if (match) {
          const userObj = match as UserProfile;
          if (userObj.password && userObj.password !== pass) {
            throw new Error('Invalid credentials. Password does not match.');
          }
          localStorage.setItem('ll_firebase_custom_uid', userObj.uid);
          localStorage.setItem('ll_sim_current_uid', userObj.uid);
          simEmitter.emit('auth_state_changed', userObj);
          return userObj;
        }
      } catch (err: any) {
        if (err.message && err.message.includes('Password does not match')) {
          throw err;
        }
        console.warn('Firestore user check failed, checking local seed users', err);
      }

      // If not found in Firestore or Firestore failed, check SEED_USERS
      const localMatch = SEED_USERS.find(u =>
        (u.email && u.email.toLowerCase() === emailOrUsername.toLowerCase()) ||
        (u.username && u.username.toLowerCase() === emailOrUsername.toLowerCase())
      );

      if (localMatch) {
        if (localMatch.password && localMatch.password !== pass) {
          throw new Error('Invalid credentials. Password does not match.');
        }
        // Try to save localMatch to Firestore so it is stored there
        try {
          await setDoc(doc(this.dbInstance, 'users', localMatch.uid), localMatch);
        } catch (e) {
          console.warn("Failed to write seed user to Firestore", e);
        }
        localStorage.setItem('ll_firebase_custom_uid', localMatch.uid);
        localStorage.setItem('ll_sim_current_uid', localMatch.uid);
        simEmitter.emit('auth_state_changed', localMatch);
        return localMatch;
      }

      // Fallback: standard Firebase Auth only if it looks like an email and is not a seed user
      if (emailOrUsername.includes('@') && this.authInstance) {
        try {
          const cred = await signInWithEmailAndPassword(this.authInstance, emailOrUsername, pass);
          const snap = await getDoc(doc(this.dbInstance, 'users', cred.user.uid));
          if (snap.exists()) {
            const u = snap.data() as UserProfile;
            localStorage.removeItem('ll_firebase_custom_uid');
            return u;
          } else {
            throw new Error('User profile record not found in Firestore.');
          }
        } catch (err: any) {
          throw new Error(err.message || 'Firebase Auth Sign-In failed.');
        }
      }
    }

    // Simulation Login
    const uList = simDb.getUsersList();
    const match = uList.find(u => 
      (u.email && u.email.toLowerCase() === emailOrUsername.toLowerCase()) || 
      (u.username && u.username.toLowerCase() === emailOrUsername.toLowerCase())
    );
    if (match) {
      if (match.password && match.password !== pass) {
        throw new Error('Invalid credentials. Password does not match.');
      }
      localStorage.setItem('ll_sim_current_uid', match.uid);
      simEmitter.emit('auth_state_changed', match);
      return match;
    } else {
      throw new Error('Invalid email, username, or password.');
    }
  }

  async logout(): Promise<void> {
    localStorage.removeItem('ll_firebase_custom_uid');
    localStorage.removeItem('ll_sim_current_uid');
    if (this.isFirebaseMode && this.authInstance) {
      await signOut(this.authInstance);
    }
    simEmitter.emit('auth_state_changed', null);
  }

  getCurrentUser(callback: (user: UserProfile | null) => void) {
    if (this.isFirebaseMode && this.authInstance && this.dbInstance) {
      const customUid = localStorage.getItem('ll_firebase_custom_uid');
      let customUnsub: (() => void) | null = null;
      let firebaseUnsub: (() => void) | null = null;

      if (customUid) {
        customUnsub = onSnapshot(doc(this.dbInstance, 'users', customUid), (docSnap) => {
          if (docSnap.exists()) {
            callback(docSnap.data() as UserProfile);
          } else {
            callback(null);
          }
        }, (err) => {
          console.error("Firestore custom user profile fetch failed", err);
          callback(null);
        });

        return () => {
          if (customUnsub) customUnsub();
        };
      }

      firebaseUnsub = onAuthStateChanged(this.authInstance, async (fUser) => {
        if (fUser) {
          onSnapshot(doc(this.dbInstance, 'users', fUser.uid), (docSnap) => {
            if (docSnap.exists()) {
              callback(docSnap.data() as UserProfile);
            } else {
              callback(null);
            }
          }, (err) => {
            console.error("Firestore user profile fetch failed", err);
            callback(null);
          });
        } else {
          callback(null);
        }
      });

      return () => {
        if (firebaseUnsub) firebaseUnsub();
      };
    } else {
      // Local Simulation Listener
      const activeUid = localStorage.getItem('ll_sim_current_uid');
      let current = activeUid ? simDb.getUser(activeUid) : null;
      callback(current);

      const subAuth = simEmitter.on('auth_state_changed', (user) => {
        callback(user);
      });

      // Also listen to current profile modifications
      let unsubProfile: (() => void) | null = null;
      if (activeUid) {
        unsubProfile = simEmitter.on(`user_${activeUid}`, (updatedUser) => {
          callback(updatedUser);
        });
      }

      return () => {
        subAuth();
        if (unsubProfile) unsubProfile();
      };
    }
  }

  // Realtime Listeners
  onUsers(callback: (users: UserProfile[]) => void) {
    if (this.isFirebaseMode && this.dbInstance) {
      return onSnapshot(collection(this.dbInstance, 'users'), (snap) => {
        const users: UserProfile[] = [];
        snap.forEach(d => users.push(d.data() as UserProfile));
        callback(users);
      });
    } else {
      callback(simDb.getUsersList());
      return simEmitter.on('users_update', (users) => {
        callback(users);
      });
    }
  }

  onEmergencies(callback: (emergencies: Emergency[]) => void) {
    if (this.isFirebaseMode && this.dbInstance) {
      const q = query(collection(this.dbInstance, 'emergencies'), orderBy('createdAt', 'desc'));
      return onSnapshot(q, (snap) => {
        const emergencies: Emergency[] = [];
        snap.forEach(d => emergencies.push(d.data() as Emergency));
        callback(emergencies);
      });
    } else {
      callback(simDb.getEmergencies());
      return simEmitter.on('emergencies_update', (emergencies) => {
        callback(emergencies);
      });
    }
  }

  onEmergencyDetail(id: string, callback: (emergency: Emergency | null) => void) {
    if (this.isFirebaseMode && this.dbInstance) {
      return onSnapshot(doc(this.dbInstance, 'emergencies', id), (snap) => {
        if (snap.exists()) {
          callback(snap.data() as Emergency);
        } else {
          callback(null);
        }
      });
    } else {
      callback(simDb.getEmergency(id));
      return simEmitter.on(`emergency_${id}`, (updated) => {
        callback(updated);
      });
    }
  }

  onMessages(emergencyId: string, callback: (messages: ChatMessage[]) => void) {
    if (this.isFirebaseMode && this.dbInstance) {
      const q = query(
        collection(this.dbInstance, 'messages'), 
        where('emergencyId', '==', emergencyId),
        orderBy('timestamp', 'asc')
      );
      return onSnapshot(q, (snap) => {
        const msgs: ChatMessage[] = [];
        snap.forEach(d => msgs.push(d.data() as ChatMessage));
        callback(msgs);
      });
    } else {
      callback(simDb.getMessages(emergencyId));
      return simEmitter.on(`messages_${emergencyId}`, (msgs) => {
        callback(msgs);
      });
    }
  }

  onNotifications(userId: string, callback: (notifications: AppNotification[]) => void) {
    if (this.isFirebaseMode && this.dbInstance) {
      const q = query(
        collection(this.dbInstance, 'notifications'), 
        where('userId', 'in', [userId, 'all']),
        orderBy('timestamp', 'desc')
      );
      return onSnapshot(q, (snap) => {
        const list: AppNotification[] = [];
        snap.forEach(d => list.push(d.data() as AppNotification));
        callback(list);
      });
    } else {
      callback(simDb.getNotifications(userId));
      return simEmitter.on(`notifications_${userId}`, (notifs) => {
        callback(notifs);
      });
    }
  }

  onAuditLogs(callback: (logs: AuditLog[]) => void) {
    if (this.isFirebaseMode && this.dbInstance) {
      const q = query(collection(this.dbInstance, 'audit_logs'), orderBy('timestamp', 'desc'));
      return onSnapshot(q, (snap) => {
        const list: AuditLog[] = [];
        snap.forEach(d => list.push(d.data() as AuditLog));
        callback(list);
      });
    } else {
      callback(simDb.getAuditLogs());
      return simEmitter.on('audit_logs_update', (logs) => {
        callback(logs);
      });
    }
  }

  onSettings(callback: (settings: SystemSettings) => void) {
    if (this.isFirebaseMode && this.dbInstance) {
      return onSnapshot(doc(this.dbInstance, 'settings', 'global'), (snap) => {
        if (snap.exists()) {
          callback(snap.data() as SystemSettings);
        }
      });
    } else {
      callback(simDb.getSettings());
      return simEmitter.on('settings_update', (settings) => {
        callback(settings);
      });
    }
  }

  // Actions
  async saveProfile(uid: string, profile: Partial<UserProfile>) {
    if (this.isFirebaseMode && this.dbInstance) {
      await updateDoc(doc(this.dbInstance, 'users', uid), profile);
    } else {
      const existing = simDb.getUser(uid);
      if (existing) {
        simDb.saveUser({ ...existing, ...profile });
      }
    }
  }

  async createEmergency(emergency: Omit<Emergency, 'id' | 'createdAt' | 'updatedAt' | 'status'>) {
    const id = 'em-' + Math.random().toString(36).substr(2, 9);
    const em: Emergency = {
      ...emergency,
      id,
      status: 'requested',
      createdAt: Date.now(),
      updatedAt: Date.now()
    };

    if (this.isFirebaseMode && this.dbInstance) {
      await setDoc(doc(this.dbInstance, 'emergencies', id), em);
      // Auto triggers notifications and system flows
      await addDoc(collection(this.dbInstance, 'audit_logs'), {
        userId: em.patientId,
        userName: em.patientName,
        userRole: 'patient',
        action: 'SOS_TRIGGERED',
        details: `SOS Triggered! Category: ${em.category}. Location: ${em.patientLat}, ${em.patientLng}`,
        timestamp: Date.now(),
        type: 'security'
      });
    } else {
      simDb.createEmergency(em);
    }
    return id;
  }

  async updateEmergency(id: string, updates: Partial<Emergency>) {
    if (this.isFirebaseMode && this.dbInstance) {
      await updateDoc(doc(this.dbInstance, 'emergencies', id), {
        ...updates,
        updatedAt: Date.now()
      });
    } else {
      simDb.updateEmergency(id, updates);
    }
  }

  async addMessage(emergencyId: string, sender: UserProfile, text: string, attachmentUrl?: string) {
    const id = 'msg-' + Math.random().toString(36).substr(2, 9);
    const msg: ChatMessage = {
      id,
      emergencyId,
      senderId: sender.uid,
      senderName: sender.name,
      senderRole: sender.role,
      message: text,
      timestamp: Date.now(),
      attachmentUrl,
      readBy: [sender.uid]
    };

    if (this.isFirebaseMode && this.dbInstance) {
      await setDoc(doc(this.dbInstance, 'messages', id), msg);
    } else {
      simDb.addMessage(msg);
    }
  }

  async addNotification(notif: Omit<AppNotification, 'id' | 'timestamp' | 'read'>) {
    if (this.isFirebaseMode && this.dbInstance) {
      const id = 'notif-' + Math.random().toString(36).substr(2, 9);
      await setDoc(doc(this.dbInstance, 'notifications', id), {
        ...notif,
        id,
        timestamp: Date.now(),
        read: false
      });
    } else {
      simDb.addNotification(notif);
    }
  }

  async markNotificationsRead(userId: string) {
    if (this.isFirebaseMode && this.dbInstance) {
      // In real firebase, retrieve unread notifications and update
      const q = query(
        collection(this.dbInstance, 'notifications'), 
        where('userId', '==', userId),
        where('read', '==', false)
      );
      const snaps = await getDocs(q);
      snaps.forEach(async d => {
        await updateDoc(doc(this.dbInstance, 'notifications', d.id), { read: true });
      });
    } else {
      simDb.markNotificationsRead(userId);
    }
  }

  async addAuditLog(log: Omit<AuditLog, 'id' | 'timestamp'>) {
    if (this.isFirebaseMode && this.dbInstance) {
      const id = 'log-' + Math.random().toString(36).substr(2, 9);
      await setDoc(doc(this.dbInstance, 'audit_logs', id), {
        ...log,
        id,
        timestamp: Date.now()
      });
    } else {
      simDb.addAuditLog(log);
    }
  }

  async updateSettings(settings: Partial<SystemSettings>) {
    if (this.isFirebaseMode && this.dbInstance) {
      await updateDoc(doc(this.dbInstance, 'settings', 'global'), settings);
    } else {
      simDb.updateSettings(settings);
    }
  }

  async approveUser(uid: string, adminName: string) {
    if (this.isFirebaseMode && this.dbInstance) {
      await updateDoc(doc(this.dbInstance, 'users', uid), { status: 'approved' });
      
      const uSnap = await getDoc(doc(this.dbInstance, 'users', uid));
      const u = uSnap.data() as UserProfile;
      
      // Notify
      const notId = 'notif-' + Math.random().toString(36).substr(2, 9);
      await setDoc(doc(this.dbInstance, 'notifications', notId), {
        id: notId,
        userId: uid,
        title: 'Account Approved! 🎉',
        body: 'Congratulations, your LifeLink responder profile has been approved.',
        type: 'status_update',
        timestamp: Date.now(),
        read: false
      });

      // Log
      const logId = 'log-' + Math.random().toString(36).substr(2, 9);
      await setDoc(doc(this.dbInstance, 'audit_logs', logId), {
        id: logId,
        userId: 'admin',
        userName: adminName,
        userRole: 'admin',
        action: 'USER_MODERATION',
        details: `Approved user ${u?.name || uid} (${u?.role || 'responder'})`,
        timestamp: Date.now(),
        type: 'admin_action'
      });
    } else {
      simDb.updateUserStatus(uid, 'approved', adminName);
    }
  }

  async suspendUser(uid: string, adminName: string) {
    if (this.isFirebaseMode && this.dbInstance) {
      await updateDoc(doc(this.dbInstance, 'users', uid), { status: 'suspended' });
      
      // Log
      const logId = 'log-' + Math.random().toString(36).substr(2, 9);
      await setDoc(doc(this.dbInstance, 'audit_logs', logId), {
        id: logId,
        userId: 'admin',
        userName: adminName,
        userRole: 'admin',
        action: 'USER_MODERATION',
        details: `Suspended user ${uid}`,
        timestamp: Date.now(),
        type: 'admin_action'
      });
    } else {
      simDb.updateUserStatus(uid, 'suspended', adminName);
    }
  }

  async uploadFile(file: File, path: string): Promise<string> {
    if (this.isFirebaseMode && this.storageInstance) {
      const storageRef = ref(this.storageInstance, path);
      await uploadBytes(storageRef, file);
      return await getDownloadURL(storageRef);
    } else {
      // Simulation File Upload: convert to DataURL
      return new Promise((resolve) => {
        const reader = new FileReader();
        reader.onloadend = () => {
          resolve(reader.result as string);
        };
        reader.readAsDataURL(file);
      });
    }
  }

  // Simulated Analytics generator
  getAnalytics() {
    return SEED_ANALYTICS;
  }
}

export const dbService = new DatabaseService();
